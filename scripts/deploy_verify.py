#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""墨韵 · 公网部署验收（只依赖标准库）。

用法：
    python scripts/deploy_verify.py [base_url] [--admin-password 环境变量或文件]

默认读取 run/cloud_admin_password.txt 中的管理员密码（不会打印）。
在有系统代理的机器上，可先设置 HTTPS_PROXY / HTTP_PROXY 环境变量。
验收不会输出任何 token、密码或 API Key，只输出检查项、状态和公开统计。
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_BASE = "https://moyun-classics.onrender.com"
TIMEOUT = int(os.environ.get("MOYUN_VERIFY_TIMEOUT", "150"))


def read_password() -> str:
    value = os.environ.get("MOYUN_CLOUD_ADMIN_PASSWORD", "").strip()
    if value:
        return value
    path = ROOT / "run" / "cloud_admin_password.txt"
    if path.exists():
        return path.read_text(encoding="utf-8").strip()
    raise SystemExit("找不到云管理员密码：请设置 MOYUN_CLOUD_ADMIN_PASSWORD 或准备 run/cloud_admin_password.txt")


def request(base: str, method: str, path: str, body: dict | None = None, token: str | None = None):
    url = base.rstrip("/") + path
    data = None
    headers = {"User-Agent": "moyun-deploy-verify/1.0", "Accept": "application/json,text/html,*/*"}
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read()
            elapsed = time.time() - started
            ctype = resp.headers.get("Content-Type", "")
            payload = None
            if "json" in ctype:
                try:
                    payload = json.loads(raw.decode("utf-8"))
                except Exception:
                    payload = None
            return resp.status, payload, raw, ctype, elapsed
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        elapsed = time.time() - started
        ctype = exc.headers.get("Content-Type", "") if exc.headers else ""
        payload = None
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            pass
        return exc.code, payload, raw, ctype, elapsed


results: list[tuple[str, bool, str]] = []


def check(name: str, cond: bool, note: str = "") -> None:
    results.append((name, bool(cond), note))
    print(("PASS" if cond else "FAIL") + "  " + name + ((" — " + note) if note else ""), flush=True)


def main() -> int:
    global TIMEOUT
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = (args[0] if args else os.environ.get("MOYUN_CLOUD_URL", DEFAULT_BASE)).rstrip("/")
    if "--fast" in sys.argv:
        TIMEOUT = 30
    admin_pw = read_password()
    print(f"目标公网地址：{base}")
    print("管理员密码：已从本地受保护文件读取（不显示）")
    print("-" * 72)

    # 1. 健康检查（免费实例休眠后首次请求可能较久，因此给足超时）
    status, data, raw, _, elapsed = request(base, "GET", "/api/health")
    check("公网健康检查 /api/health", status == 200 and isinstance(data, dict) and data.get("ok") is True and data.get("service") == "墨韵",
          f"HTTP {status} · {elapsed:.2f}s · {data.get('time') if isinstance(data, dict) else ''}")
    warm = elapsed
    # Render 云主机系统时钟为 UTC；业务时间必须显式按北京时间写入，否则“几分钟前”会差 8 小时。
    try:
        server_time = datetime.strptime(str((data or {}).get("time", "")), "%Y-%m-%d %H:%M:%S")
        bj_now = datetime.now(timezone(timedelta(hours=8))).replace(tzinfo=None)
        drift = abs((bj_now - server_time).total_seconds())
        check("公网业务时间使用北京时间（UTC+8）", drift <= 180, f"server={server_time} · 北京时间={bj_now.strftime('%Y-%m-%d %H:%M:%S')} · 偏差={drift:.0f}s")
    except Exception as exc:
        check("公网业务时间使用北京时间（UTC+8）", False, "时间解析失败: " + str(exc))

    # 2. 首页与静态资源
    status, _, raw, ctype, _ = request(base, "GET", "/")
    html = raw.decode("utf-8", errors="ignore")
    check("公网首页可打开（墨韵 SPA）", status == 200 and "墨韵" in html and "/static/js/app.js" in html, f"HTTP {status} · {len(raw)} bytes")
    status, _, raw, ctype, _ = request(base, "GET", "/static/css/app.css")
    check("样式资源 app.css", status == 200 and len(raw) > 50_000 and "text/css" in ctype, f"HTTP {status} · {len(raw)} bytes")
    status, _, raw, ctype, _ = request(base, "GET", "/static/js/app.js")
    check("脚本资源 app.js", status == 200 and len(raw) > 2_000, f"HTTP {status} · {len(raw)} bytes")
    status, _, raw, ctype, _ = request(base, "GET", "/static/assets/books/hongloumeng.webp")
    check("书籍封面图（红楼）", status == 200 and len(raw) > 10_000 and "image" in ctype, f"HTTP {status} · {len(raw)} bytes")
    status, _, raw, ctype, _ = request(base, "GET", "/static/assets/img/banner-honglou.jpg")
    check("首页古画横幅（红楼）", status == 200 and len(raw) > 100_000 and "image" in ctype, f"HTTP {status} · {len(raw)} bytes")

    # 3. 初始数据与公开首页数据
    status, home, _, _, elapsed_home = request(base, "GET", "/api/home")
    stats = (home or {}).get("stats") or {}
    check("首页统计（794 三元组 / 398 人物 / 791 关系 / 41 用户）",
          status == 200 and stats.get("triples") == 794 and stats.get("nodes") == 398 and stats.get("relations") == 791 and stats.get("users") == 41,
          f"triples={stats.get('triples')} nodes={stats.get('nodes')} relations={stats.get('relations')} users={stats.get('users')} · {elapsed_home:.2f}s")
    books = (home or {}).get("books") or []
    check("四部名著卡片与素材", len(books) == 4 and all(b.get("cover", "").startswith("/static/") for b in books), ", ".join(b.get("name", "?") for b in books))

    # 4. 密码覆盖：原演示密码不可登陆，云管理员密码可登录
    status, data, _, _, _ = request(base, "POST", "/api/auth/login", {"username": "admin", "password": "Admin@123456"})
    check("默认管理员密码已被云密钥覆盖", status == 401 and isinstance(data, dict) and data.get("ok") is False, f"HTTP {status}")
    status, admin_login, _, _, _ = request(base, "POST", "/api/auth/login", {"username": "admin", "password": admin_pw})
    admin_token = (admin_login or {}).get("token") or ""
    admin_user = (admin_login or {}).get("user") or {}
    check("管理员使用独立云密码登录", status == 200 and bool(admin_token) and admin_user.get("role") == "admin" and admin_user.get("username") == "admin",
          f"HTTP {status} · user={admin_user.get('nickname')} · role={admin_user.get('role')}")
    status, demo_login, _, _, _ = request(base, "POST", "/api/auth/login", {"username": "demo", "password": "Demo@123456"})
    demo_token = (demo_login or {}).get("token") or ""
    demo_user = (demo_login or {}).get("user") or {}
    check("演示读者账号可用（demo）", status == 200 and bool(demo_token) and demo_user.get("role") == "user" and demo_user.get("username") == "demo",
          f"HTTP {status} · user={demo_user.get('nickname')}")
    status, me, _, _, _ = request(base, "GET", "/api/auth/me", token=admin_token)
    check("登录态 /api/auth/me", status == 200 and (me or {}).get("user", {}).get("username") == "admin", f"HTTP {status}")

    # 5. 权限边界
    status, data, _, _, _ = request(base, "GET", "/api/admin/nodes?page=1&page_size=1", token=admin_token)
    check("管理员可访问知识管理 API", status == 200 and (data or {}).get("total") == 398, f"HTTP {status} · total={(data or {}).get('total')}")
    status, data, _, _, _ = request(base, "GET", "/api/admin/nodes?page=1&page_size=1", token=demo_token)
    check("普通用户不能访问知识管理 API", status == 403, f"HTTP {status}")
    status, data, _, _, _ = request(base, "GET", "/api/graph?book=hongloumeng")
    check("未登录不能读取图谱数据", status == 401, f"HTTP {status}")

    # 6. 本地知识图谱问答
    status, local_qa, _, _, elapsed_qa = request(base, "POST", "/api/qa", {"question": "贾宝玉的父亲是谁？"}, token=admin_token)
    local_qa = local_qa or {}
    check("本地图谱问答（贾宝玉的父亲 → 贾政）",
          status == 200 and local_qa.get("source") == "local" and "贾政" in (local_qa.get("answer") or "") and local_qa.get("intent") == "relation",
          f"HTTP {status} · source={local_qa.get('source')} · intent={local_qa.get('intent')} · {elapsed_qa:.2f}s")

    # 7. DeepSeek 增强问答（公网必须证实真的连通，而不只是配置项）
    q = "为什么经典作品总能跨越时代打动读者？"
    status, llm_qa, _, _, elapsed_llm = request(base, "POST", "/api/qa", {"question": q}, token=admin_token)
    llm_qa = llm_qa or {}
    llm_answer = llm_qa.get("answer") or ""
    refs = llm_qa.get("refs") or []
    check("DeepSeek 增强问答（公网真实调用）",
          status == 200 and llm_qa.get("source") == "deepseek" and llm_qa.get("intent") == "deepseek" and len(llm_answer) >= 200,
          f"HTTP {status} · source={llm_qa.get('source')} · intent={llm_qa.get('intent')} · answer_len={len(llm_answer)} · {elapsed_llm:.2f}s")
    check("DeepSeek 回答带有来源依据（含 AI 标识）", any(r.get("kind") in ("ai", "llm", "deepseek") for r in refs) and len(refs) >= 1,
          "refs=" + ", ".join(f"{r.get('label')}" for r in refs[:4]))

    # 8. 图谱 / 词云 / 大屏
    status, graph, _, _, _ = request(base, "GET", "/api/graph?book=hongloumeng&focus=" + urllib.parse.quote("贾宝玉") + "&depth=1", token=admin_token)
    graph = graph or {}
    check("知识图谱：贾宝玉一阶关系", status == 200 and len(graph.get("nodes") or []) == 25 and len(graph.get("edges") or []) == 56,
          f"HTTP {status} · nodes={len(graph.get('nodes') or [])} · edges={len(graph.get('edges') or [])}")
    status, graph_all, _, _, _ = request(base, "GET", "/api/graph", token=admin_token)
    graph_all = graph_all or {}
    check("知识图谱：四书全量", status == 200 and len(graph_all.get("nodes") or []) == 398 and len(graph_all.get("edges") or []) == 791,
          f"HTTP {status} · nodes={len(graph_all.get('nodes') or [])} · edges={len(graph_all.get('edges') or [])}")
    status, wc, _, _, _ = request(base, "GET", "/api/wordcloud", token=admin_token)
    wc = wc or {}
    wc_books = wc.get("books") or []
    check("人物词云：四书四图", status == 200 and len(wc_books) == 4 and all(len(b.get("items") or []) >= 30 for b in wc_books),
          ", ".join(f"{b.get('name')}={len(b.get('items') or [])}" for b in wc_books))
    status, dash, _, _, _ = request(base, "GET", "/api/dashboard/overview", token=admin_token)
    dash = dash or {}
    ds = dash.get("stats") or {}
    check("数据大屏：统计、热度与近期问答",
          status == 200 and ds.get("triples") == 794 and ds.get("nodes") == 398 and ds.get("relations") == 791 and ds.get("users") == 41 and len(dash.get("work_heat") or []) == 4 and len(dash.get("system_heat", {}).get("labels") or []) == 7,
          f"HTTP {status} · regions={len(dash.get('regions') or [])} · jobs={len(dash.get('jobs') or [])} · role_heat={len(dash.get('role_heat') or [])}")
    rq = dash.get("recent_questions") or []
    check("数据大屏显示公网刚刚发生的问答", len(rq) >= 2 and any((x.get("question") or "").startswith("贾宝玉的父亲") for x in rq),
          f"recent={len(rq)} · 最新={rq[0].get('question', '') if rq else ''}")

    # 9. 历史记录与会话清理
    status, hist, _, _, _ = request(base, "GET", "/api/qa/history?limit=10", token=admin_token)
    hist = hist or {}
    check("管理员问答历史包含刚提的两个公网问题", status == 200 and (hist.get("total") or 0) >= 2, f"HTTP {status} · total={hist.get('total')}")
    for tok in (admin_token, demo_token):
        if tok:
            request(base, "POST", "/api/auth/logout", {}, token=tok)

    ok = sum(1 for _, passed, _ in results if passed)
    total = len(results)
    print("-" * 72)
    print(f"部署验收：{ok}/{total} 通过")
    print(f"冷启动首请求耗时：{warm:.2f}s（Render 免费实例休眠后首个请求可能需 30–60s）")
    if ok == total:
        print("PUBLIC_DEPLOY_OK")
        return 0
    print("PUBLIC_DEPLOY_FAILED")
    return 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except SystemExit:
        raise
    except Exception as exc:  # noqa: BLE001
        print("部署验收脚本异常：" + type(exc).__name__ + ": " + str(exc))
        raise SystemExit(2)
