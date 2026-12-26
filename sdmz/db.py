# -*- coding: utf-8 -*-
"""SQLite 数据层：建表、真实图谱导入与演示数据初始化。

说明：
- 图谱三元组 100% 来自原项目 data/triples（真实数据）；
- 用户表全部为虚构演示账号，不复制原 sdmz.sql 中的任何身份证号、手机号、邮箱等个人信息；
- qa_demand / work_heat 含原项目 tb_qa_log 的匿名聚合热度。
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DEFAULT_DB_PATH = DATA_DIR / "sdmz.db"
DB_PATH = Path(os.environ.get("SDMZ_DB_PATH", str(DEFAULT_DB_PATH)))
TRIPLE_DIR = DATA_DIR / "triples"
PBKDF2_ROUNDS = 120_000
# 业务时间统一按北京时间记录（UTC+8，无夏令时）。云主机通常为 UTC，
# 若直接用 datetime.now()，数据大屏与“几分钟前”会在云端偏差 8 小时。
CN_TZ = timezone(timedelta(hours=8))

BOOKS_KEY_ORDER = ["hongloumeng", "sanguoyanyi", "shuihuzhuan", "xiyouji"]


def configure_db(path: str | Path | None = None) -> None:
    global DB_PATH
    if path:
        DB_PATH = Path(path)
    else:
        DB_PATH = Path(os.environ.get("SDMZ_DB_PATH", str(DEFAULT_DB_PATH)))
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)


def now_dt() -> datetime:
    """返回北京时间（naive，精确到秒），与本地 SQLite 中已有的时间字符串格式一致。"""
    return datetime.now(CN_TZ).replace(tzinfo=None)


def now_str() -> str:
    return now_dt().strftime("%Y-%m-%d %H:%M:%S")


def today_str() -> str:
    return now_dt().strftime("%Y-%m-%d")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${salt}${dk.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algo, rounds, salt, digest = encoded.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), int(rounds))
        return secrets.compare_digest(dk.hex(), digest)
    except Exception:
        return False


@contextmanager
def connect():
    conn = sqlite3.connect(str(DB_PATH), timeout=20)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 10000")
    try:
        yield conn
    finally:
        conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    nickname TEXT NOT NULL,
    realname TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('admin','user')),
    status INTEGER NOT NULL DEFAULT 1,
    gender TEXT NOT NULL DEFAULT 'U',
    age INTEGER,
    region TEXT NOT NULL DEFAULT '',
    job TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    book_key TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '其他',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(book_key, name)
);
CREATE TABLE IF NOT EXISTS relations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER NOT NULL REFERENCES nodes(id) ON DELETE RESTRICT,
    target_id INTEGER NOT NULL REFERENCES nodes(id) ON DELETE RESTRICT,
    relation TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(source_id, target_id, relation)
);
CREATE TABLE IF NOT EXISTS auth_sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT NOT NULL,
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    success INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS qa_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    intent TEXT NOT NULL DEFAULT 'general',
    source TEXT NOT NULL DEFAULT 'local',
    book_key TEXT,
    entities TEXT NOT NULL DEFAULT '[]',
    refs TEXT NOT NULL DEFAULT '[]',
    suggestions TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS qa_demand (
    book_key TEXT NOT NULL,
    name TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (book_key, name)
);
CREATE TABLE IF NOT EXISTS work_heat (
    book_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_nodes_book ON nodes(book_key);
CREATE INDEX IF NOT EXISTS idx_relations_source ON relations(source_id);
CREATE INDEX IF NOT EXISTS idx_relations_target ON relations(target_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_qa_logs_user ON qa_logs(user_id, id);
CREATE INDEX IF NOT EXISTS idx_login_logs_created ON login_logs(created_at);
"""


def _parse_triples():
    """读取四书三元组，返回节点与去重后的关系。"""
    node_categories: dict[tuple[str, str], str] = {}
    node_order: list[tuple[str, str]] = []
    edges: set[tuple[str, str, str, str]] = set()
    raw_rows = 0
    duplicates = 0
    for book_key in BOOKS_KEY_ORDER:
        path = TRIPLE_DIR / f"{book_key}.txt"
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if not line:
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) != 5:
                raise ValueError(f"三元组格式错误：{path.name}: {line}")
            a, b, rel, cat_a, cat_b = parts
            raw_rows += 1
            for name, cat in ((a, cat_a), (b, cat_b)):
                key = (book_key, name)
                if key not in node_categories:
                    node_categories[key] = cat or "其他"
                    node_order.append(key)
            edge = (book_key, a, b, rel)
            if edge in edges:
                duplicates += 1
            else:
                edges.add(edge)
    return node_order, node_categories, edges, raw_rows, duplicates


READER_NICKNAMES = [
    "听雨轩主", "青衫客", "蘅芜君", "枕霞旧友", "怡红公子", "潇湘馆主", "稻香老农",
    "蕉下客", "菱洲客", "藕榭闲人", "临江仙", "卧龙先生", "凤雏", "及时雨", "玉麒麟",
    "智多星", "入云龙", "豹子头", "花和尚", "齐天大圣", "天蓬元帅", "卷帘大将",
    "广寒客", "太虚幻境", "大观园客", "金陵旧梦", "烟雨江南", "燕赵书生", "白山黑水",
    "姑苏游子", "沪上墨客", "徽州砚生", "燕都拾遗", "荆楚行吟", "巴蜀散人", "闽江渡客",
    "潇湘夜雨", "岭南听蝉", "沽上闲人",
]
READER_REALNAMES = [
    "周若溪", "沈知微", "陆清和", "顾南乔", "苏念安", "程砚秋", "许星河", "江晚吟",
    "唐疏影", "宋云舟", "林见鹿", "白书瑶", "秦时月", "叶听澜", "温如初", "谢清欢",
    "孟书言", "柳知意", "楚云间", "何似锦",
]


def _env_password(name: str, default: str) -> str:
    """云端部署时用环境变量覆盖初始账号密码；未设置时保留本地演示默认值。"""
    value = os.environ.get(name)
    if value is None or value == "":
        return default
    if not (8 <= len(value) <= 72):
        raise ValueError(f"{name} 长度需为 8–72 位（当前 {len(value)} 位）")
    return value


def _seed_users(conn: sqlite3.Connection) -> tuple[list[int], dict[str, int]]:
    """建立 41 个虚构演示用户（1 管理员 + 1 演示用户 + 39 读者）。"""
    rng = random.Random(20240816)
    now = now_dt()

    # 与原文档大屏截图一致的用户画像总量：M28 / F12 / U1；学生26 / 公务员5 / 医生3 / IT3 / 艺术家2 / 教师1 / 未填1。
    genders = ["M"] * 27 + ["F"] * 11 + ["U"] * 1
    jobs = ["学生"] * 25 + ["公务员"] * 5 + ["医生"] * 3 + ["IT工程师"] * 3 + ["艺术家"] * 2 + [""] * 1
    ages = [19] * 16 + [22] * 12 + [25, 31, 31, 33, 33, 33, 41, 45, 10, 21] + [None]
    regions = (
        ["浙江"] * 10 + ["河北"] * 6 + ["黑龙江"] * 5 + ["江苏"] * 3 + ["上海"] * 3
        + ["安徽"] * 2 + ["北京"] * 2 + ["湖北"] * 2 + ["四川"] * 2
        + ["福建", "湖南", "广东", "天津"]
    )
    for arr in (genders, jobs, ages, regions):
        rng.shuffle(arr)
    assert len(genders) == len(jobs) == len(ages) == len(regions) == 39, (len(genders), len(jobs), len(ages), len(regions))

    admin_password = _env_password("MOYUN_ADMIN_PASSWORD", "Admin@123456")
    demo_password = _env_password("MOYUN_DEMO_PASSWORD", "Demo@123456")
    rows: list[dict] = []
    # 管理员与演示账号
    ts_admin = (now - timedelta(days=196, hours=3)).strftime("%Y-%m-%d %H:%M:%S")
    ts_demo = (now - timedelta(days=151, hours=6)).strftime("%Y-%m-%d %H:%M:%S")
    rows.append(dict(
        username="admin", password_hash=hash_password(admin_password), nickname="墨韵主人", realname="林知远",
        role="admin", status=1, gender="M", age=33, region="浙江", job="教师",
        email="admin@moyun.example", phone="13800001001", bio="少挨导师骂，笑着活下去。愿以一杯清茶，读尽四时好书。",
        avatar="/static/assets/avatars/avatar1.png", created_at=ts_admin, updated_at=ts_admin,
    ))
    rows.append(dict(
        username="demo", password_hash=hash_password(demo_password), nickname="听雨书生", realname="苏晚晴",
        role="user", status=1, gender="F", age=22, region="江苏", job="学生",
        email="demo@moyun.example", phone="13800001002", bio="一卷在手，且听风雨。正在把四大名著重新读一遍。",
        avatar="/static/assets/avatars/avatar2.png", created_at=ts_demo, updated_at=ts_demo,
    ))

    for i in range(39):
        idx = i + 1
        gender = genders[i]
        avatar = ""
        if i < 12:
            avatar = "/static/assets/avatars/avatar1.png" if gender == "M" else ("/static/assets/avatars/avatar2.png" if gender == "F" else "")
        created = now - timedelta(days=148 - i * 3, hours=1 + i % 9, minutes=(i * 7) % 60)
        rows.append(dict(
            username=f"reader{idx:02d}", password_hash="!", nickname=READER_NICKNAMES[i],
            realname=READER_REALNAMES[i % len(READER_REALNAMES)], role="user",
            status=0 if idx == 39 else 1, gender=gender, age=ages[i], region=regions[i], job=jobs[i],
            email=f"reader{idx:02d}@moyun.example", phone="",
            bio="" if i % 4 else "愿在书页之间，遇见更辽阔的自己。",
            avatar=avatar, created_at=created.strftime("%Y-%m-%d %H:%M:%S"),
            updated_at=created.strftime("%Y-%m-%d %H:%M:%S"),
        ))

    for r in rows:
        conn.execute(
            """INSERT INTO users (username,password_hash,nickname,realname,role,status,gender,age,region,job,email,phone,bio,avatar,created_at,updated_at)
               VALUES (:username,:password_hash,:nickname,:realname,:role,:status,:gender,:age,:region,:job,:email,:phone,:bio,:avatar,:created_at,:updated_at)""",
            r,
        )
    ids = [r[0] for r in conn.execute("SELECT id FROM users ORDER BY id").fetchall()]
    by_username = {r["username"]: r["id"] for r in conn.execute("SELECT id, username FROM users").fetchall()}
    return ids, by_username


def _seed_login_logs(conn: sqlite3.Connection) -> None:
    """生成过去 14 天的演示登录记录（仅虚构账号），让系统热度图有内容可读。"""
    rng = random.Random(731)
    now = now_dt()
    today = now.date()
    user_rows = conn.execute("SELECT id, username FROM users WHERE status = 1 ORDER BY id").fetchall()
    users = [(r["id"], r["username"]) for r in user_rows]
    counts = [4, 6, 5, 8, 11, 9, 7, 12, 15, 10, 8, 12, 9, 4]
    agents = [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131.0 Safari/537.36",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
    ]
    for i, count in enumerate(counts):
        day = today - timedelta(days=13 - i)
        for j in range(count):
            uid, uname = rng.choice(users)
            if day == today:
                dt = now - timedelta(minutes=7 * (j + 1) + rng.randrange(3), seconds=rng.randrange(50))
            else:
                dt = datetime.combine(day, datetime.min.time()) + timedelta(hours=8 + rng.randrange(12), minutes=rng.randrange(60), seconds=rng.randrange(60))
            conn.execute(
                "INSERT INTO login_logs (user_id, username, ip, user_agent, success, created_at) VALUES (?,?,?,?,?,?)",
                (uid, uname, f"10.8.0.{rng.randint(10, 240)}", rng.choice(agents), 1, dt.strftime("%Y-%m-%d %H:%M:%S")),
            )
    # 根据登录日志回填最近登录时间
    conn.execute(
        """UPDATE users SET last_login_at = (
               SELECT MAX(created_at) FROM login_logs WHERE login_logs.user_id = users.id AND success = 1
           ) WHERE EXISTS (SELECT 1 FROM login_logs WHERE login_logs.user_id = users.id AND success = 1)"""
    )
    # 管理员与演示账号确保拥有最近登录时间，且演示登录记录在近两天内
    admin_id = conn.execute("SELECT id FROM users WHERE username='admin'").fetchone()["id"]
    demo_id = conn.execute("SELECT id FROM users WHERE username='demo'").fetchone()["id"]
    for uid, uname, offset_h in [(admin_id, "admin", 27), (demo_id, "demo", 4)]:
        dt = now - timedelta(hours=offset_h)
        conn.execute(
            "INSERT INTO login_logs (user_id, username, ip, user_agent, success, created_at) VALUES (?,?,?,?,?,?)",
            (uid, uname, "127.0.0.1", agents[1], 1, dt.strftime("%Y-%m-%d %H:%M:%S")),
        )
        conn.execute("UPDATE users SET last_login_at = MAX(COALESCE(last_login_at, ''), ?) WHERE id = ?", (dt.strftime("%Y-%m-%d %H:%M:%S"), uid))


def _seed_metrics(conn: sqlite3.Connection, node_names: set[tuple[str, str]]) -> None:
    path = DATA_DIR / "seed_metrics.json"
    if not path.exists():
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return
    for book_key, count in data.get("work_heat", {}).items():
        conn.execute("INSERT OR REPLACE INTO work_heat (book_key, count) VALUES (?,?)", (book_key, int(count)))
    for book_key, items in data.get("person_demand", {}).items():
        for item in items:
            name = item["name"]
            if (book_key, name) in node_names:
                conn.execute(
                    "INSERT INTO qa_demand (book_key, name, count) VALUES (?,?,?) ON CONFLICT(book_key,name) DO UPDATE SET count = count + excluded.count",
                    (book_key, name, int(item["count"])),
                )


def seed_database(conn: sqlite3.Connection, quiet: bool = False) -> dict:
    now = now_str()
    node_order, node_categories, edges, raw_rows, dup_rows = _parse_triples()
    book_idx = {k: i for i, k in enumerate(BOOKS_KEY_ORDER)}
    node_order.sort(key=lambda k: (book_idx[k[0]], k[1]))
    # 保留三元组首次出现的顺序更贴近原始数据；先按书顺序、再按首次出现顺序
    seen_order: list[tuple[str, str]] = []
    for item in node_order:
        seen_order.append(item)
    # 重新按首次出现顺序（以书为块）排序，方便管理员表展示
    first_seen: dict[tuple[str, str], int] = {}
    i = 0
    for book_key in BOOKS_KEY_ORDER:
        path = TRIPLE_DIR / f"{book_key}.txt"
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip():
                continue
            a, b, *_ = [p.strip() for p in line.split(",")]
            for key in ((book_key, a), (book_key, b)):
                if key not in first_seen:
                    first_seen[key] = i
                    i += 1
    ordered_nodes = sorted(node_categories.keys(), key=lambda k: first_seen[k])
    node_id: dict[tuple[str, str], int] = {}
    for book_key, name in ordered_nodes:
        cur = conn.execute(
            "INSERT INTO nodes (name, book_key, category, summary, created_at, updated_at) VALUES (?,?,?,?,?,?)",
            (name, book_key, node_categories[(book_key, name)], "", now, now),
        )
        node_id[(book_key, name)] = cur.lastrowid
    for book_key, a, b, rel in sorted(edges, key=lambda e: (book_idx[e[0]], node_id[(e[0], e[1])], node_id[(e[0], e[2])], e[3])):
        conn.execute(
            "INSERT INTO relations (source_id, target_id, relation, created_at, updated_at) VALUES (?,?,?,?,?)",
            (node_id[(book_key, a)], node_id[(book_key, b)], rel, now, now),
        )
    user_ids, _ = _seed_users(conn)
    _seed_login_logs(conn)
    _seed_metrics(conn, set(node_categories.keys()))
    conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('seed_version', '1')")
    conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_at', ?)", (now,))
    summary = {
        "raw_rows": raw_rows,
        "duplicate_rows": dup_rows,
        "nodes": len(node_categories),
        "relations": len(edges),
        "users": len(user_ids),
    }
    if not quiet:
        print(f"[seed] 真实图谱：原始三元组 {raw_rows} 行，去重重复 {dup_rows} 行 → 节点 {len(node_categories)}，关系 {len(edges)}；演示用户 {len(user_ids)}。")
    return summary


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)


def init_db(reset: bool = False, quiet: bool = False) -> None:
    """初始化数据库；若已存在则保留用户修改，不重复灌入种子数据。"""
    configure_db(DB_PATH)
    if reset:
        for suffix in ("", "-wal", "-shm"):
            p = Path(str(DB_PATH) + suffix)
            if p.exists():
                p.unlink()
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    fresh = not DB_PATH.exists() or DB_PATH.stat().st_size == 0
    with connect() as conn:
        create_schema(conn)
        conn.commit()
        has_seed = conn.execute("SELECT value FROM meta WHERE key='seed_version'").fetchone()
        if fresh or not has_seed:
            # 检查是否有残留数据，避免主键冲突
            if not has_seed:
                n = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
                if n == 0:
                    seed_database(conn, quiet=quiet)
                    conn.commit()
                else:
                    conn.execute("INSERT OR IGNORE INTO meta (key,value) VALUES ('seed_version','1')")
                    conn.commit()
        elif not quiet:
            n = conn.execute("SELECT COUNT(*) AS c FROM nodes").fetchone()["c"]
            m = conn.execute("SELECT COUNT(*) AS c FROM relations").fetchone()["c"]
            print(f"[db] 已加载现有数据库：节点 {n}，关系 {m}，路径 {DB_PATH}")


def row_to_dict(row: sqlite3.Row | None) -> dict | None:
    return dict(row) if row is not None else None


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="初始化墨韵平台数据库")
    parser.add_argument("--reset", action="store_true", help="清空数据库并重新导入")
    parser.add_argument("--db", default=None, help="数据库路径")
    args = parser.parse_args()
    configure_db(args.db)
    init_db(reset=args.reset)
