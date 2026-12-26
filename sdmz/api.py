# -*- coding: utf-8 -*-
"""墨韵平台 JSON API：认证、问答、图谱、词云、数据大屏与后台管理。"""
from __future__ import annotations

import base64
import json
import re
import secrets
import sqlite3
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta
from urllib.parse import unquote

from . import content as C
from . import db
from .qa import QAService

RAW_TRIPLE_COUNT = 794
SESSION_DAYS = 7
BOOK_KEYS = list(C.BOOK_ORDER) if "BOOK_ORDER" in dir(C) else list(C.BOOKS)
BOOK_NAMES = {k: v["name"] for k, v in C.BOOKS.items()}
AVATARS = ["/static/assets/avatars/avatar1.png", "/static/assets/avatars/avatar2.png"]
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_RE = re.compile(r"^[0-9+\-\s]{5,20}$")

ALLOWED_PROFILE = ("nickname", "realname", "email", "phone", "age", "gender", "region", "job", "bio", "avatar")


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _like(value: str) -> str:
    return "%" + value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def _json_load(text, fallback):
    try:
        value = json.loads(text) if text else fallback
        return value if isinstance(value, type(fallback)) else fallback
    except Exception:
        return fallback


def _public_user(row) -> dict:
    d = dict(row)
    d.pop("password_hash", None)
    return d


def _parse_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


def _valid_book(key) -> str:
    key = str(key or "").strip()
    if key not in C.BOOKS:
        raise ApiError(400, "来源作品不存在")
    return key


def _int_arg(query: dict, name: str, default: int, minimum: int = 1, maximum: int = 1000) -> int:
    try:
        value = int(query.get(name, default))
    except (TypeError, ValueError):
        value = default
    return max(minimum, min(maximum, value))


def _page_args(query: dict, default_size: int = 10) -> tuple[int, int]:
    page = _int_arg(query, "page", 1, 1, 100000)
    size = _int_arg(query, "page_size", default_size, 1, 500)
    return page, size


def _validate_text(value, name: str, *, required: bool = False, max_len: int = 80) -> str:
    text = "" if value is None else str(value).strip()
    if required and not text:
        raise ApiError(400, f"{name}不能为空")
    if len(text) > max_len:
        raise ApiError(400, f"{name}不能超过 {max_len} 个字符")
    return text


class Api:
    def __init__(self):
        self.qa = QAService()

    # ------------------------------------------------------------------
    # 会话与认证
    # ------------------------------------------------------------------
    def _token(self, token: str | None) -> str:
        token = (token or "").strip()
        if token.lower().startswith("bearer "):
            token = token[7:].strip()
        return token

    def _current(self, conn, token: str | None):
        token = self._token(token)
        if not token:
            return None
        row = conn.execute(
            "SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id "
            "WHERE s.token=? AND s.expires_at>? AND u.status=1",
            (token, db.now_str()),
        ).fetchone()
        return row

    def _require_user(self, conn, token: str | None):
        row = self._current(conn, token)
        if not row:
            raise ApiError(401, "登录状态已失效，请重新登录")
        return row

    def _require_admin(self, conn, token: str | None):
        row = self._require_user(conn, token)
        if row["role"] != "admin":
            raise ApiError(403, "此操作仅管理员可用")
        return row

    def _issue_token(self, conn, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        now = db.now_dt()
        expires = now + timedelta(days=SESSION_DAYS)
        conn.execute("DELETE FROM auth_sessions WHERE expires_at<=?", (db.now_str(),))
        conn.execute(
            "INSERT INTO auth_sessions (token,user_id,created_at,expires_at) VALUES (?,?,?,?)",
            (token, user_id, now.strftime("%Y-%m-%d %H:%M:%S"), expires.strftime("%Y-%m-%d %H:%M:%S")),
        )
        return token

    def _login(self, conn, body, ip: str, ua: str):
        username = str(body.get("username", "")).strip()
        password = str(body.get("password", ""))
        if not username or not password:
            raise ApiError(400, "请输入用户名和密码")
        row = conn.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
        ok = bool(row and row["password_hash"] != "!" and db.verify_password(password, row["password_hash"]))
        now = db.now_str()
        conn.execute(
            "INSERT INTO login_logs (user_id,username,ip,user_agent,success,created_at) VALUES (?,?,?,?,?,?)",
            (row["id"] if row else None, username[:40], (ip or "")[:64], (ua or "")[:200], 1 if ok else 0, now),
        )
        if not ok:
            conn.commit()
            raise ApiError(401, "用户名或密码错误")
        if not row["status"]:
            conn.commit()
            raise ApiError(403, "该账号已被停用，请联系管理员")
        token = self._issue_token(conn, row["id"])
        conn.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, row["id"]))
        conn.commit()
        return {"token": token, "user": _public_user(row), "expires_in": SESSION_DAYS * 86400}

    def _register(self, conn, body):
        username = str(body.get("username", "")).strip()
        nickname = str(body.get("nickname", "")).strip()
        password = str(body.get("password", ""))
        if not USERNAME_RE.match(username):
            raise ApiError(400, "用户名需为 3–20 位字母、数字或下划线")
        if not 1 <= len(nickname) <= 20:
            raise ApiError(400, "昵称长度需为 1–20 个字符")
        if not 6 <= len(password) <= 32:
            raise ApiError(400, "密码长度需为 6–32 位")
        if not _parse_bool(body.get("agreement")):
            raise ApiError(400, "请先阅读并同意用户协议")
        if conn.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
            raise ApiError(409, "该用户名已被占用，换一个试试")
        now = db.now_str()
        cur = conn.execute(
            "INSERT INTO users (username,password_hash,nickname,role,status,gender,region,job,avatar,created_at,updated_at) "
            "VALUES (?,?,?,'user',1,'U','','',?,?,?)",
            (username, db.hash_password(password), nickname, AVATARS[0] if len(username) % 2 else AVATARS[1], now, now),
        )
        token = self._issue_token(conn, cur.lastrowid)
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
        return {"token": token, "user": _public_user(row), "expires_in": SESSION_DAYS * 86400}

    def _auth_me(self, conn, token):
        row = self._require_user(conn, token)
        return {"user": _public_user(row)}

    def _auth_logout(self, conn, token):
        token = self._token(token)
        conn.execute("DELETE FROM auth_sessions WHERE token=?", (token,))
        conn.commit()
        return {"ok": True}

    def _auth_profile(self, conn, token, body):
        row = self._require_user(conn, token)
        data = {k: body[k] for k in ALLOWED_PROFILE if k in body}
        if not data:
            raise ApiError(400, "没有需要保存的字段")
        nickname = _validate_text(data.get("nickname", row["nickname"]), "昵称", required=True, max_len=20)
        realname = _validate_text(data.get("realname", row["realname"]), "姓名", max_len=20)
        email = _validate_text(data.get("email", row["email"]), "邮箱", max_len=80)
        if email and not EMAIL_RE.match(email):
            raise ApiError(400, "邮箱格式不正确")
        phone = _validate_text(data.get("phone", row["phone"]), "手机号", max_len=20)
        if phone and not PHONE_RE.match(phone):
            raise ApiError(400, "手机号格式不正确")
        gender = str(data.get("gender", row["gender"]) or "U").upper()
        if gender not in ("M", "F", "U"):
            raise ApiError(400, "性别参数不正确")
        age = data.get("age", row["age"])
        if age in ("", None):
            age = None
        else:
            try:
                age = int(age)
            except (TypeError, ValueError):
                raise ApiError(400, "年龄需为整数")
            if not 1 <= age <= 120:
                raise ApiError(400, "年龄需在 1–120 之间")
        region = _validate_text(data.get("region", row["region"]), "所在地", max_len=20)
        if region and region not in C.REGIONS:
            raise ApiError(400, "请选择有效的所在地")
        job = _validate_text(data.get("job", row["job"]), "职业", max_len=20)
        if job and job not in C.JOBS:
            raise ApiError(400, "请选择有效的职业")
        bio = _validate_text(data.get("bio", row["bio"]), "个人签名", max_len=120)
        avatar = data.get("avatar", row["avatar"]) or ""
        if not isinstance(avatar, str) or len(avatar) > 1_400_000:
            raise ApiError(400, "头像文件过大，请选择不超过 800KB 的图片")
        if avatar and not (avatar.startswith("/static/assets/avatars/") or avatar.startswith("data:image/")):
            raise ApiError(400, "头像格式不支持")
        if avatar.startswith("data:image/"):
            if not re.match(r"^data:image/(png|jpeg|jpg|gif|webp);base64,", avatar):
                raise ApiError(400, "仅支持 JPG、PNG、GIF、WebP 图片")
            try:
                raw = base64.b64decode(avatar.split(",", 1)[1], validate=True)
            except Exception:
                raise ApiError(400, "头像数据无法解析")
            if len(raw) > 800 * 1024:
                raise ApiError(400, "头像图片不能大于 800KB")
        conn.execute(
            "UPDATE users SET nickname=?,realname=?,email=?,phone=?,age=?,gender=?,region=?,job=?,bio=?,avatar=?,updated_at=? WHERE id=?",
            (nickname, realname, email, phone, age, gender, region, job, bio, avatar, db.now_str(), row["id"]),
        )
        conn.commit()
        fresh = conn.execute("SELECT * FROM users WHERE id=?", (row["id"],)).fetchone()
        return {"user": _public_user(fresh), "message": "个人资料已保存"}

    def _auth_password(self, conn, token, body):
        row = self._require_user(conn, token)
        old = str(body.get("old_password", ""))
        new = str(body.get("new_password", ""))
        if not db.verify_password(old, row["password_hash"]):
            raise ApiError(400, "当前密码不正确")
        if not 6 <= len(new) <= 32:
            raise ApiError(400, "新密码长度需为 6–32 位")
        if new == old:
            raise ApiError(400, "新密码不能与当前密码相同")
        conn.execute("UPDATE users SET password_hash=?,updated_at=? WHERE id=?", (db.hash_password(new), db.now_str(), row["id"]))
        conn.execute("DELETE FROM auth_sessions WHERE user_id=? AND token<>?", (row["id"], self._token(token)))
        conn.commit()
        return {"message": "密码已修改，其他设备已自动退出"}

    # ------------------------------------------------------------------
    # 首页、图书
    # ------------------------------------------------------------------
    def _book_cards(self, conn):
        nodes = [dict(r) for r in conn.execute("SELECT id,name,book_key,category FROM nodes")]
        rels = [dict(r) for r in conn.execute("SELECT source_id,target_id FROM relations")]
        by_id = {n["id"]: n for n in nodes}
        deg = Counter()
        book_rel = Counter()
        for r in rels:
            deg[r["source_id"]] += 1
            deg[r["target_id"]] += 1
            s = by_id.get(r["source_id"])
            if s:
                book_rel[s["book_key"]] += 1
        cards = []
        for key in BOOK_KEYS:
            b = dict(C.BOOKS[key])
            bn = [n for n in nodes if n["book_key"] == key]
            top = sorted(bn, key=lambda n: (-deg[n["id"]], n["id"]))[:3]
            b.update({
                "key": key,
                "name": C.BOOKS[key]["name"],
                "cover": f"/static/assets/books/{key}.webp",
                "banner": f"/static/assets/img/banner-{ {'hongloumeng':'honglou','sanguoyanyi':'sanguo','shuihuzhuan':'shuihu','xiyouji':'xiyou'}[key] }.jpg",
                "nodes": len(bn),
                "relations": book_rel[key],
                "top_characters": [{"name": n["name"], "degree": deg[n["id"]]} for n in top],
            })
            cards.append(b)
        return cards

    def _home(self, conn):
        cards = self._book_cards(conn)
        stat = self._stats(conn)
        return {
            "site": C.SITE,
            "books": cards,
            "stats": stat,
            "suggestions": C.SUGGESTED_QUESTIONS,
        }

    def _book(self, conn, key: str):
        key = _valid_book(key)
        card = next((b for b in self._book_cards(conn) if b["key"] == key), None)
        rels = conn.execute(
            "SELECT r.relation, COUNT(*) c FROM relations r JOIN nodes n ON n.id=r.source_id WHERE n.book_key=? GROUP BY r.relation ORDER BY c DESC, r.relation LIMIT 16",
            (key,),
        ).fetchall()
        top = conn.execute(
            "SELECT n.id,n.name,n.category,n.summary, COUNT(r.id) degree FROM nodes n LEFT JOIN relations r ON r.source_id=n.id OR r.target_id=n.id "
            "WHERE n.book_key=? GROUP BY n.id ORDER BY degree DESC, n.id LIMIT 10",
            (key,),
        ).fetchall()
        card["top_people"] = [{"name": r["name"], "category": r["category"], "degree": r["degree"], "summary": r["summary"]} for r in top]
        card["relation_types"] = [{"name": r["relation"], "value": r["c"]} for r in rels]
        return {"book": card}

    # ------------------------------------------------------------------
    # 问答
    # ------------------------------------------------------------------
    def _qa_ask(self, conn, token, body):
        user = self._require_user(conn, token)
        question = _validate_text(body.get("question"), "问题", required=True, max_len=300)
        try:
            result = self.qa.answer(conn, question)
        except ValueError as exc:
            raise ApiError(400, str(exc))
        now = db.now_str()
        entities = result.get("entities") or []
        cur = conn.execute(
            "INSERT INTO qa_logs (user_id,question,answer,intent,source,book_key,entities,refs,suggestions,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (
                user["id"], question, result["answer"], result.get("intent", "general"), result.get("source", "local"),
                result.get("book_key"), json.dumps(entities, ensure_ascii=False),
                json.dumps(result.get("refs") or [], ensure_ascii=False), json.dumps(result.get("suggestions") or [], ensure_ascii=False), now,
            ),
        )
        qid = cur.lastrowid
        # 角色热度：优先落在答案所属书目；没有书目时按实体所在书目录入
        target_books = []
        for name in entities[:6]:
            row = None
            if result.get("book_key"):
                row = conn.execute("SELECT book_key FROM nodes WHERE name=? AND book_key=?", (name, result["book_key"])).fetchone()
            if row is None:
                row = conn.execute("SELECT book_key FROM nodes WHERE name=? LIMIT 1", (name,)).fetchone()
            if row:
                target_books.append(row["book_key"])
                conn.execute(
                    "INSERT INTO qa_demand (book_key,name,count) VALUES (?,?,1) ON CONFLICT(book_key,name) DO UPDATE SET count=count+1",
                    (row["book_key"], name),
                )
        target_book = result.get("book_key") if result.get("book_key") in C.BOOKS else (target_books[0] if target_books else None)
        if target_book:
            conn.execute(
                "INSERT INTO work_heat (book_key,count) VALUES (?,1) ON CONFLICT(book_key) DO UPDATE SET count=count+1",
                (target_book,),
            )
        conn.commit()
        return {
            "id": qid, "question": question, "answer": result["answer"], "intent": result.get("intent", "general"),
            "source": result.get("source", "local"), "entities": entities, "book_key": result.get("book_key"),
            "refs": result.get("refs") or [], "suggestions": result.get("suggestions") or [], "created_at": now,
        }

    @staticmethod
    def _qa_row(row) -> dict:
        d = dict(row)
        d["entities"] = _json_load(d.get("entities"), [])
        d["refs"] = _json_load(d.get("refs"), [])
        d["suggestions"] = _json_load(d.get("suggestions"), [])
        return d

    def _qa_history(self, conn, token, query):
        user = self._require_user(conn, token)
        limit = _int_arg(query, "limit", 100, 1, 200)
        rows = conn.execute(
            "SELECT id,question,answer,intent,source,book_key,entities,refs,suggestions,created_at FROM qa_logs WHERE user_id=? ORDER BY id DESC LIMIT ?",
            (user["id"], limit),
        ).fetchall()
        return {"items": [self._qa_row(r) for r in rows], "total": conn.execute("SELECT COUNT(*) c FROM qa_logs WHERE user_id=?", (user["id"],)).fetchone()["c"]}

    def _qa_clear(self, conn, token):
        user = self._require_user(conn, token)
        conn.execute("DELETE FROM qa_logs WHERE user_id=?", (user["id"],))
        conn.commit()
        return {"ok": True, "message": "问答记录已清空"}

    # ------------------------------------------------------------------
    # 知识图谱与词云
    # ------------------------------------------------------------------
    def _graph(self, conn, query):
        book = str(query.get("book", "") or "").strip()
        if book and book not in C.BOOKS:
            raise ApiError(400, "未知的作品筛选")
        focus_name = str(query.get("focus", "") or "").strip()[:30]
        try:
            depth = int(query.get("depth", 1))
        except (TypeError, ValueError):
            depth = 1
        depth = 2 if depth >= 2 else 1
        nodes = [dict(r) for r in conn.execute("SELECT id,name,book_key,category,summary FROM nodes ORDER BY id")]
        rels = [dict(r) for r in conn.execute("SELECT id,source_id,target_id,relation FROM relations ORDER BY id")]
        by_id = {n["id"]: n for n in nodes}
        degree = Counter()
        adj = defaultdict(list)
        for r in rels:
            if r["source_id"] in by_id and r["target_id"] in by_id:
                degree[r["source_id"]] += 1
                degree[r["target_id"]] += 1
                adj[r["source_id"]].append(r["target_id"])
                adj[r["target_id"]].append(r["source_id"])
        focus = None
        if focus_name:
            candidates = [n for n in nodes if n["name"] == focus_name and (not book or n["book_key"] == book)]
            if not candidates:
                candidates = [n for n in nodes if n["name"] == focus_name]
            if not candidates:
                raise ApiError(404, f"图谱中暂未收录人物「{focus_name}」")
            focus = candidates[0]
        scope_book = book or (focus["book_key"] if focus else None)
        selected = set()
        truncated = False
        if focus is not None:
            dist = {focus["id"]: 0}
            q = deque([focus["id"]])
            while q:
                cur = q.popleft()
                if dist[cur] >= depth:
                    continue
                for nxt in adj[cur]:
                    if nxt not in dist:
                        dist[nxt] = dist[cur] + 1
                        q.append(nxt)
            ids = list(dist)
            cap = 90
            if len(ids) > cap:
                ids = sorted(ids, key=lambda i: (dist[i], -degree[i]))[:cap]
                truncated = True
            selected = set(ids)
        else:
            selected = {n["id"] for n in nodes if not book or n["book_key"] == book}
            # 单本书全量；全部作品模式下最多展示 398 位（当前数据全部可展示）
        chosen = [n for n in nodes if n["id"] in selected]
        if focus is not None:
            chosen.sort(key=lambda n: (dist[n["id"]], -degree[n["id"]], n["id"]))
        else:
            chosen.sort(key=lambda n: (-degree[n["id"]], n["id"]))
        mode_book = bool(scope_book)
        notes_map = getattr(C, "CHARACTER_NOTES", {}) or {}
        for n in chosen:
            if mode_book:
                group = n["category"] or "其他"
                sub = ""
            else:
                group = C.BOOKS[n["book_key"]]["name"]
                sub = n["category"]
            n["group"] = group
            n["sub_category"] = sub
            n["book_name"] = C.BOOKS[n["book_key"]]["name"]
            n["value"] = degree[n["id"]]
            n["is_focus"] = bool(focus and n["id"] == focus["id"])
            # 人物档案：以内容库中的精编小传补全图谱侧栏，数据库字段为空时也能给读者
            # 提供身份、性格、关键情节与结局等可读信息。
            note = (notes_map.get(n["book_key"]) or {}).get(n["name"]) or {}
            if note and not str(n.get("summary") or "").strip():
                n["summary"] = note.get("bio") or ""
            n["epithet"] = note.get("epithet") or ""
            n["traits"] = note.get("traits") or ""
            n["events"] = note.get("events") or []
            n["fate"] = note.get("fate") or ""
        group_count = Counter(n["group"] for n in chosen)
        categories = [{"name": name, "count": count} for name, count in group_count.most_common()]
        chosen_ids = {n["id"] for n in chosen}
        edges = []
        for r in rels:
            if r["source_id"] in chosen_ids and r["target_id"] in chosen_ids:
                s, t = by_id[r["source_id"]], by_id[r["target_id"]]
                edges.append({"id": r["id"], "source": r["source_id"], "target": r["target_id"], "relation": r["relation"], "source_name": s["name"], "target_name": t["name"]})
        return {
            "nodes": chosen, "edges": edges, "categories": categories,
            "focus": ({"id": focus["id"], "name": focus["name"], "book_key": focus["book_key"]} if focus else None),
            "depth": depth, "book": scope_book, "book_name": C.BOOKS[scope_book]["name"] if scope_book else "四大名著",
            "mode": "category" if mode_book else "book", "group_mode": "category" if mode_book else "book",
            "total": {"nodes": len(nodes), "edges": len(rels)}, "truncated": truncated,
        }

    def _wordcloud(self, conn):
        nodes = [dict(r) for r in conn.execute("SELECT id,name,book_key,category FROM nodes ORDER BY id")]
        degree = Counter()
        for r in conn.execute("SELECT source_id,target_id FROM relations"):
            degree[r["source_id"]] += 1
            degree[r["target_id"]] += 1
        demand = {(r["book_key"], r["name"]): r["count"] for r in conn.execute("SELECT book_key,name,count FROM qa_demand")}
        books = []
        accents = {"hongloumeng": "#a33a31", "sanguoyanyi": "#385086", "shuihuzhuan": "#2f6e49", "xiyouji": "#b8772e"}
        for key in BOOK_KEYS:
            bn = [n for n in nodes if n["book_key"] == key]
            items = []
            for n in bn:
                deg = degree[n["id"]]
                dm = demand.get((key, n["name"]), 0)
                # 关系度是骨架，问答热度作为加权；最小值为 5 保证字形可读
                val = 5 + deg * 2 + dm * 2
                items.append({"name": n["name"], "value": int(val), "degree": int(deg), "demand": int(dm), "category": n["category"]})
            items.sort(key=lambda x: (-x["value"], x["name"]))
            shown = items[:100]
            books.append({"key": key, "name": C.BOOKS[key]["name"], "accent": accents[key], "items": shown, "total": len(items), "top": shown[:6]})
        return {"books": books}

    # ------------------------------------------------------------------
    # 数据大屏
    # ------------------------------------------------------------------
    @staticmethod
    def _stats(conn):
        nodes = conn.execute("SELECT COUNT(*) c FROM nodes").fetchone()["c"]
        rels = conn.execute("SELECT COUNT(*) c FROM relations").fetchone()["c"]
        users = conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"]
        return {"triples": RAW_TRIPLE_COUNT, "nodes": nodes, "relations": rels, "users": users,
                "raw_triples": RAW_TRIPLE_COUNT, "unique_relations": rels}

    def _dashboard(self, conn, token):
        self._require_user(conn, token)
        stats = self._stats(conn)
        # 统一用数据层定义的北京时间，避免云主机（UTC）与本地时间不一致。
        today = db.now_dt().date()
        days = [today - timedelta(days=i) for i in range(6, -1, -1)]
        login_daily = {r["d"]: r["c"] for r in conn.execute("SELECT substr(created_at,1,10) d, COUNT(*) c FROM login_logs WHERE success=1 GROUP BY d")}
        qa_daily = {r["d"]: r["c"] for r in conn.execute("SELECT substr(created_at,1,10) d, COUNT(*) c FROM qa_logs GROUP BY d")}
        heat = [{"label": d.strftime("%m-%d"), "value": int(login_daily.get(d.isoformat(), 0) + qa_daily.get(d.isoformat(), 0) * 2)} for d in days]
        regions = [{"name": r["region"], "value": r["c"]} for r in conn.execute("SELECT region,COUNT(*) c FROM users WHERE region<>'' GROUP BY region ORDER BY c DESC, region LIMIT 8")]
        jobs = [{"name": r["job"] or "其他", "value": r["c"]} for r in conn.execute("SELECT job,COUNT(*) c FROM users GROUP BY job ORDER BY c DESC")]
        ages = Counter()
        for r in conn.execute("SELECT age FROM users"):
            a = r["age"]
            if a is None:
                ages["未填写"] += 1
            elif a <= 20:
                ages["10–20 岁"] += 1
            elif a <= 30:
                ages["21–30 岁"] += 1
            elif a <= 40:
                ages["31–40 岁"] += 1
            else:
                ages["40 岁以上"] += 1
        age_groups = [{"name": k, "value": v} for k, v in ages.most_common()]
        gender_map = {"M": "男", "F": "女", "U": "未填写"}
        genders = [{"name": gender_map.get(r["gender"], "未填写"), "value": r["c"]} for r in conn.execute("SELECT gender,COUNT(*) c FROM users GROUP BY gender")]
        wh = {r["book_key"]: r["count"] for r in conn.execute("SELECT book_key,count FROM work_heat")}
        work_heat = [{"key": k, "name": C.BOOKS[k]["name"], "value": int(wh.get(k, 0))} for k in sorted(BOOK_KEYS, key=lambda x: -int(wh.get(x, 0)))]
        role_heat = [{"name": r["name"], "value": r["c"], "book_key": r["book_key"], "book": BOOK_NAMES.get(r["book_key"], "")} for r in conn.execute("SELECT name,SUM(count) c, MAX(book_key) book_key FROM qa_demand GROUP BY name ORDER BY c DESC, name LIMIT 14")]
        recent = []
        for r in conn.execute(
            "SELECT q.id,q.question,q.book_key,q.intent,q.created_at, COALESCE(u.nickname,'游客') nickname FROM qa_logs q LEFT JOIN users u ON u.id=q.user_id ORDER BY q.id DESC LIMIT 6"
        ):
            d = dict(r)
            d["book"] = BOOK_NAMES.get(d.pop("book_key") or "", "通识")
            recent.append(d)
        return {
            "stats": stats, "system_heat": {"labels": [h["label"] for h in heat], "values": [h["value"] for h in heat]},
            "regions": regions, "jobs": jobs, "age_groups": age_groups, "genders": genders,
            "work_heat": work_heat, "role_heat": role_heat, "recent_questions": recent,
            "updated_at": db.now_str(),
        }

    # ------------------------------------------------------------------
    # 后台管理：节点 / 关系 / 用户
    # ------------------------------------------------------------------
    def _admin_options(self, conn, token):
        self._require_admin(conn, token)
        cats = defaultdict(set)
        for r in conn.execute("SELECT DISTINCT book_key,category FROM nodes"):
            cats[r["book_key"]].add(r["category"])
        rel_names = [r["relation"] for r in conn.execute("SELECT relation, COUNT(*) c FROM relations GROUP BY relation ORDER BY c DESC, relation LIMIT 40")]
        return {
            "books": [{"key": k, "name": C.BOOKS[k]["name"]} for k in BOOK_KEYS],
            "categories": {k: sorted(v) for k, v in cats.items()},
            "relation_names": rel_names, "regions": C.REGIONS, "jobs": C.JOBS,
        }

    def _admin_nodes(self, conn, token, query):
        self._require_admin(conn, token)
        page, size = _page_args(query)
        where, args = ["1=1"], []
        book = str(query.get("book", "") or "").strip()
        if book:
            where.append("n.book_key=?"); args.append(_valid_book(book))
        q = str(query.get("search", "") or "").strip()
        if q:
            where.append("(n.name LIKE ? ESCAPE '\\' OR n.category LIKE ? ESCAPE '\\' OR n.summary LIKE ? ESCAPE '\\')")
            pat = _like(q); args += [pat, pat, pat]
        sql_where = " AND ".join(where)
        total = conn.execute(f"SELECT COUNT(*) c FROM nodes n WHERE {sql_where}", args).fetchone()["c"]
        rows = conn.execute(
            "SELECT n.id,n.name,n.book_key,n.category,n.summary,n.created_at, "
            "(SELECT COUNT(*) FROM relations r WHERE r.source_id=n.id OR r.target_id=n.id) degree "
            f"FROM nodes n WHERE {sql_where} ORDER BY n.id LIMIT ? OFFSET ?", args + [size, (page - 1) * size],
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r); d["book_name"] = BOOK_NAMES.get(d["book_key"], d["book_key"]); items.append(d)
        return {"items": items, "total": total, "page": page, "page_size": size}

    def _admin_node_save(self, conn, token, body, node_id: int | None = None):
        self._require_admin(conn, token)
        existing = None
        if node_id is not None:
            existing = conn.execute("SELECT * FROM nodes WHERE id=?", (node_id,)).fetchone()
            if not existing:
                raise ApiError(404, "实体不存在")
        name = _validate_text(body.get("name", existing["name"] if existing else None), "名称", required=True, max_len=20)
        book_key = _valid_book(body.get("book_key", existing["book_key"] if existing else None))
        category = _validate_text(body.get("category", existing["category"] if existing else "其他"), "类别", required=True, max_len=20)
        summary = _validate_text(body.get("summary", existing["summary"] if existing else ""), "人物简介", max_len=500)
        dup = conn.execute("SELECT id FROM nodes WHERE book_key=? AND name=? AND id<>?", (book_key, name, node_id or 0)).fetchone()
        if dup:
            raise ApiError(409, "同一部作品中已存在同名人物")
        if existing and existing["book_key"] != book_key:
            rel_count = conn.execute(
                "SELECT COUNT(*) c FROM relations WHERE source_id=? OR target_id=?", (node_id, node_id)
            ).fetchone()["c"]
            if rel_count:
                raise ApiError(409, f"该人物仍有 {rel_count} 条关系记录，不能更改所属作品；请先处理相关关系")
        now = db.now_str()
        if existing:
            conn.execute("UPDATE nodes SET name=?,book_key=?,category=?,summary=?,updated_at=? WHERE id=?", (name, book_key, category, summary, now, node_id))
            conn.commit()
            return {"ok": True, "id": node_id, "message": "实体已更新"}
        cur = conn.execute(
            "INSERT INTO nodes (name,book_key,category,summary,created_at,updated_at) VALUES (?,?,?,?,?,?)",
            (name, book_key, category, summary, now, now),
        )
        conn.commit()
        return {"ok": True, "id": cur.lastrowid, "message": "实体已新增"}

    def _admin_node_delete(self, conn, token, node_id: int):
        self._require_admin(conn, token)
        existing = conn.execute("SELECT id,name FROM nodes WHERE id=?", (node_id,)).fetchone()
        if not existing:
            raise ApiError(404, "实体不存在")
        count = conn.execute("SELECT COUNT(*) c FROM relations WHERE source_id=? OR target_id=?", (node_id, node_id)).fetchone()["c"]
        if count:
            raise ApiError(409, f"该人物仍有 {count} 条关系记录，请先删除关系后再删除实体")
        conn.execute("DELETE FROM nodes WHERE id=?", (node_id,))
        conn.commit()
        return {"ok": True, "message": "实体已删除"}

    def _admin_relations(self, conn, token, query):
        self._require_admin(conn, token)
        page, size = _page_args(query)
        where, args = ["1=1"], []
        q = str(query.get("search", "") or "").strip()
        if q:
            pat = _like(q)
            where.append("(r.relation LIKE ? ESCAPE '\\' OR sn.name LIKE ? ESCAPE '\\' OR tn.name LIKE ? ESCAPE '\\')")
            args += [pat, pat, pat]
        book = str(query.get("book", "") or "").strip()
        if book:
            where.append("sn.book_key=?"); args.append(_valid_book(book))
        sql_where = " AND ".join(where)
        base = "FROM relations r JOIN nodes sn ON sn.id=r.source_id JOIN nodes tn ON tn.id=r.target_id "
        total = conn.execute(f"SELECT COUNT(*) c {base}WHERE {sql_where}", args).fetchone()["c"]
        rows = conn.execute(
            "SELECT r.id,r.source_id,r.target_id,r.relation,r.created_at,r.updated_at, sn.name source_name,sn.book_key book_key,tn.name target_name "
            f"{base}WHERE {sql_where} ORDER BY r.id LIMIT ? OFFSET ?", args + [size, (page - 1) * size],
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r); d["book_name"] = BOOK_NAMES.get(d["book_key"], d["book_key"]); items.append(d)
        return {"items": items, "total": total, "page": page, "page_size": size}

    def _admin_relation_save(self, conn, token, body, rel_id: int | None = None):
        self._require_admin(conn, token)
        existing = None
        if rel_id is not None:
            existing = conn.execute("SELECT * FROM relations WHERE id=?", (rel_id,)).fetchone()
            if not existing:
                raise ApiError(404, "关系不存在")
        relation = _validate_text(body.get("relation", existing["relation"] if existing else None), "关系名", required=True, max_len=20)
        try:
            source_id = int(body.get("source_id", existing["source_id"] if existing else 0))
            target_id = int(body.get("target_id", existing["target_id"] if existing else 0))
        except (TypeError, ValueError):
            raise ApiError(400, "请选择节点")
        if source_id == target_id:
            raise ApiError(400, "关系两端不能是同一个人物")
        s = conn.execute("SELECT id,name,book_key FROM nodes WHERE id=?", (source_id,)).fetchone()
        t = conn.execute("SELECT id,name,book_key FROM nodes WHERE id=?", (target_id,)).fetchone()
        if not s or not t:
            raise ApiError(400, "所选人物不存在，请刷新后重试")
        if s["book_key"] != t["book_key"]:
            raise ApiError(400, "关系两端必须属于同一部作品，以便图谱按作品筛选")
        dup = conn.execute(
            "SELECT id FROM relations WHERE source_id=? AND target_id=? AND relation=? AND id<>?",
            (source_id, target_id, relation, rel_id or 0),
        ).fetchone()
        if dup:
            raise ApiError(409, "这条关系已经存在，无需重复添加")
        now = db.now_str()
        if existing:
            conn.execute("UPDATE relations SET source_id=?,target_id=?,relation=?,updated_at=? WHERE id=?", (source_id, target_id, relation, now, rel_id))
            conn.commit()
            return {"ok": True, "id": rel_id, "message": "关系已更新"}
        cur = conn.execute(
            "INSERT INTO relations (source_id,target_id,relation,created_at,updated_at) VALUES (?,?,?,?,?)",
            (source_id, target_id, relation, now, now),
        )
        conn.commit()
        return {"ok": True, "id": cur.lastrowid, "message": "关系已新增"}

    def _admin_relation_delete(self, conn, token, rel_id: int):
        self._require_admin(conn, token)
        if not conn.execute("SELECT 1 FROM relations WHERE id=?", (rel_id,)).fetchone():
            raise ApiError(404, "关系不存在")
        conn.execute("DELETE FROM relations WHERE id=?", (rel_id,))
        conn.commit()
        return {"ok": True, "message": "关系已删除"}

    def _admin_users(self, conn, token, query):
        self._require_admin(conn, token)
        page, size = _page_args(query)
        q = str(query.get("search", "") or "").strip()
        where, args = ["1=1"], []
        if q:
            pat = _like(q)
            where.append("(username LIKE ? ESCAPE '\\' OR nickname LIKE ? ESCAPE '\\' OR realname LIKE ? ESCAPE '\\' OR region LIKE ? ESCAPE '\\' OR job LIKE ? ESCAPE '\\')")
            args += [pat, pat, pat, pat, pat]
        sql_where = " AND ".join(where)
        total = conn.execute(f"SELECT COUNT(*) c FROM users WHERE {sql_where}", args).fetchone()["c"]
        rows = conn.execute(
            f"SELECT id,username,nickname,realname,role,status,gender,age,region,job,email,phone,bio,avatar,created_at,updated_at,last_login_at "
            f"FROM users WHERE {sql_where} ORDER BY id LIMIT ? OFFSET ?", args + [size, (page - 1) * size],
        ).fetchall()
        summary = {
            "total": conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
            "admins": conn.execute("SELECT COUNT(*) c FROM users WHERE role='admin'").fetchone()["c"],
            "active": conn.execute("SELECT COUNT(*) c FROM users WHERE status=1").fetchone()["c"],
            "disabled": conn.execute("SELECT COUNT(*) c FROM users WHERE status=0").fetchone()["c"],
        }
        return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": size, "summary": summary}

    def _admin_user_update(self, conn, token, user_id: int, body):
        admin = self._require_admin(conn, token)
        target = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if not target:
            raise ApiError(404, "用户不存在")
        role = body.get("role", target["role"])
        status = body.get("status", target["status"])
        if role not in ("admin", "user"):
            raise ApiError(400, "角色参数不正确")
        try:
            status = int(status)
        except (TypeError, ValueError):
            raise ApiError(400, "状态参数不正确")
        if status not in (0, 1):
            raise ApiError(400, "状态参数不正确")
        if target["id"] == admin["id"] and (role != "admin" or status != 1):
            raise ApiError(400, "不能停用或降级当前登录的管理员账号")
        if target["role"] == "admin" and role != "admin":
            admins = conn.execute("SELECT COUNT(*) c FROM users WHERE role='admin' AND status=1").fetchone()["c"]
            if admins <= 1:
                raise ApiError(400, "至少需要保留一名启用状态的管理员")
        conn.execute("UPDATE users SET role=?,status=?,updated_at=? WHERE id=?", (role, status, db.now_str(), user_id))
        if status == 0:
            conn.execute("DELETE FROM auth_sessions WHERE user_id=?", (user_id,))
        conn.commit()
        return {"ok": True, "message": "用户状态已更新"}

    # ------------------------------------------------------------------
    # 路由分发
    # ------------------------------------------------------------------
    def dispatch(self, method: str, path: str, query: dict, body: dict, token: str | None, *, ip: str = "", ua: str = ""):
        method = method.upper()
        body = body if isinstance(body, dict) else {}
        parts = [unquote(p) for p in path.strip("/").split("/") if p]
        if not parts or parts[0] != "api":
            raise ApiError(404, "接口不存在")
        seg = parts[1:]
        try:
            with db.connect() as conn:
                # 公共接口
                if method == "GET" and seg == ["health"]:
                    return {"ok": True, "service": "墨韵", "time": db.now_str()}
                if method == "POST" and seg == ["auth", "login"]:
                    return self._login(conn, body, ip, ua)
                if method == "POST" and seg == ["auth", "register"]:
                    return self._register(conn, body)
                if method == "GET" and seg == ["home"]:
                    return self._home(conn)
                if method == "GET" and seg == ["meta", "options"]:
                    # 公开的基础选项：供个人资料填写地区 / 职业使用（不含任何用户数据）
                    return {"regions": C.REGIONS, "jobs": C.JOBS}
                if method == "GET" and len(seg) == 2 and seg[0] == "books":
                    return self._book(conn, seg[1])
                # 需登录
                if method == "GET" and seg == ["auth", "me"]:
                    return self._auth_me(conn, token)
                if method == "POST" and seg == ["auth", "logout"]:
                    return self._auth_logout(conn, token)
                if method == "PUT" and seg == ["auth", "profile"]:
                    return self._auth_profile(conn, token, body)
                if method == "PUT" and seg == ["auth", "password"]:
                    return self._auth_password(conn, token, body)
                if method == "POST" and seg == ["qa"]:
                    return self._qa_ask(conn, token, body)
                if method == "GET" and seg == ["qa", "history"]:
                    return self._qa_history(conn, token, query)
                if method == "DELETE" and seg == ["qa", "history"]:
                    return self._qa_clear(conn, token)
                if method == "DELETE" and len(seg) == 3 and seg[:2] == ["qa", "history"]:
                    user = self._require_user(conn, token)
                    conn.execute("DELETE FROM qa_logs WHERE id=? AND user_id=?", (int(seg[2]), user["id"]))
                    conn.commit()
                    return {"ok": True}
                if method == "GET" and seg == ["graph"]:
                    self._require_user(conn, token)
                    return self._graph(conn, query)
                if method == "GET" and seg == ["wordcloud"]:
                    self._require_user(conn, token)
                    return self._wordcloud(conn)
                if method == "GET" and seg == ["dashboard", "overview"]:
                    return self._dashboard(conn, token)
                # 管理端
                if len(seg) >= 1 and seg[0] == "admin":
                    if seg[1:] == ["options"] and method == "GET":
                        return self._admin_options(conn, token)
                    if seg[1:] == ["nodes"] and method == "GET":
                        return self._admin_nodes(conn, token, query)
                    if seg[1:] == ["nodes"] and method == "POST":
                        return self._admin_node_save(conn, token, body)
                    if len(seg) == 3 and seg[1] == "nodes" and method in ("PUT", "DELETE"):
                        nid = int(seg[2])
                        if method == "PUT":
                            return self._admin_node_save(conn, token, body, nid)
                        return self._admin_node_delete(conn, token, nid)
                    if seg[1:] == ["relations"] and method == "GET":
                        return self._admin_relations(conn, token, query)
                    if seg[1:] == ["relations"] and method == "POST":
                        return self._admin_relation_save(conn, token, body)
                    if len(seg) == 3 and seg[1] == "relations" and method in ("PUT", "DELETE"):
                        rid = int(seg[2])
                        if method == "PUT":
                            return self._admin_relation_save(conn, token, body, rid)
                        return self._admin_relation_delete(conn, token, rid)
                    if seg[1:] == ["users"] and method == "GET":
                        return self._admin_users(conn, token, query)
                    if len(seg) == 3 and seg[1] == "users" and method == "PUT":
                        return self._admin_user_update(conn, token, int(seg[2]), body)
                raise ApiError(404, "接口不存在")
        except ValueError as exc:
            # 路径里 id 不是整数等
            if isinstance(exc, ApiError):
                raise
            raise ApiError(400, "请求参数不正确")
        except ApiError:
            raise
        except sqlite3.IntegrityError:
            raise ApiError(409, "数据冲突，请检查是否重复")
