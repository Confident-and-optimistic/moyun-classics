# -*- coding: utf-8 -*-
"""云部署模式冒烟测试（不联网、不触碰正式数据库）：

1) 用环境变量覆盖初始管理员 / 演示用户密码，且不会回退到本地默认密码；
2) 验证 HOST / PORT 环境变量生效；
3) 验证 MOYUN_LLM_DAILY_LIMIT 达到上限后，未命中本地知识库的问题不再请求大模型；
4) 验证启动日志与代码中不打印管理员密码或 API Key。

运行：python scripts/cloud_smoke.py
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUN = ROOT / "run"
RUN.mkdir(exist_ok=True)
TEST_DB = RUN / "cloud_smoke.db"
SERVER_DB = RUN / "cloud_smoke_server.db"
PORT = 8029
ADMIN_PW = "CloudAdmin#2026"
DEMO_PW = "CloudDemo#2026"
TEST_LLM_KEY = "dummy-key-not-real"
CHECKS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    CHECKS.append((name, bool(ok), detail))
    print(("  PASS  " if ok else "  FAIL  ") + name + (f" — {detail}" if detail else ""))


def request(base: str, method: str, path: str, body=None, token: str | None = None):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        try:
            return exc.code, json.loads(raw)
        except Exception:
            return exc.code, {"ok": False, "error": raw}


def clean(path: Path) -> None:
    for p in [path, Path(str(path) + "-wal"), Path(str(path) + "-shm")]:
        try:
            p.unlink()
        except FileNotFoundError:
            pass


def part_db_and_llm_limit() -> None:
    print("\n[1/2] 数据库环境变量与 DeepSeek 每日配额（进程内）")
    for p in (TEST_DB, SERVER_DB):
        clean(p)
    os.environ["SDMZ_DB_PATH"] = str(TEST_DB)
    os.environ["MOYUN_ADMIN_PASSWORD"] = ADMIN_PW
    os.environ["MOYUN_DEMO_PASSWORD"] = DEMO_PW
    os.environ["MOYUN_LLM_DAILY_LIMIT"] = "1"
    os.environ["DEEPSEEK_API_KEY"] = TEST_LLM_KEY
    sys.path.insert(0, str(ROOT))
    from sdmz import db, qa  # noqa: E402

    db.init_db(reset=True, quiet=True)
    with db.connect() as conn:
        users = {r["username"]: dict(r) for r in conn.execute("SELECT * FROM users WHERE username IN ('admin','demo')")}
        check("初始用户数 41、节点 398、关系 791",
              conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"] == 41
              and conn.execute("SELECT COUNT(*) c FROM nodes").fetchone()["c"] == 398
              and conn.execute("SELECT COUNT(*) c FROM relations").fetchone()["c"] == 791)
        check("MOYUN_ADMIN_PASSWORD 覆盖管理员初始密码",
              db.verify_password(ADMIN_PW, users["admin"]["password_hash"])
              and not db.verify_password("Admin@123456", users["admin"]["password_hash"]))
        check("MOYUN_DEMO_PASSWORD 覆盖演示用户初始密码",
              db.verify_password(DEMO_PW, users["demo"]["password_hash"])
              and not db.verify_password("Demo@123456", users["demo"]["password_hash"]))

        svc = qa.QAService()
        check("读取 MOYUN_LLM_DAILY_LIMIT=1", svc._llm_daily_limit() == 1)
        check("初始今日 LLM 用量为 0", svc._llm_used_today(conn) == 0)
        # 伪造一条今天成功的 DeepSeek 日志，使配额达到上限。
        now = time.strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO qa_logs (user_id,question,answer,intent,source,book_key,entities,refs,suggestions,created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            (users["admin"]["id"], "配额测试占位", "占位", "deepseek", "deepseek", "", "[]", "[]", "[]", now),
        )
        conn.commit()
        check("今日 DeepSeek 成功次数达到 1", svc._llm_used_today(conn) == 1)
        result = svc.answer(conn, "为什么经典作品总能跨越时代打动读者？")
        check("配额用尽后回退本地兜底而非请求模型",
              result.get("source") == "local" and result.get("intent") != "deepseek")
        check("配额用尽提示追加在本地答案中",
              "今日 DeepSeek 增强体验额度（1 次）已用完" in result.get("answer", ""))
        # 清理环境，避免影响后续子进程与 shell 之外的逻辑。
        os.environ.pop("DEEPSEEK_API_KEY", None)
        os.environ.pop("MOYUN_LLM_DAILY_LIMIT", None)


def part_server_env() -> None:
    print("\n[2/2] HOST / PORT 环境变量与登录密码（子进程 + HTTP）")
    base = f"http://127.0.0.1:{PORT}"
    env = os.environ.copy()
    env.update({
        "PORT": str(PORT),
        "HOST": "127.0.0.1",
        "SDMZ_DB_PATH": str(SERVER_DB),
        "MOYUN_ADMIN_PASSWORD": ADMIN_PW,
        "MOYUN_DEMO_PASSWORD": DEMO_PW,
        "MOYUN_LLM_DAILY_LIMIT": "5",
        "PYTHONUTF8": "1",
        "PYTHONUNBUFFERED": "1",
    })
    for k in ("DEEPSEEK_API_KEY", "OPENAI_API_KEY", "MOYUN_HOST", "MOYUN_PORT"):
        env.pop(k, None)
    proc = subprocess.Popen(
        [sys.executable, "run.py"], cwd=str(ROOT), env=env,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
    )
    log = ""
    try:
        deadline = time.time() + 25
        healthy = False
        while time.time() < deadline:
            if proc.poll() is not None:
                break
            try:
                status, data = request(base, "GET", "/api/health")
                if status == 200 and data.get("ok"):
                    healthy = True
                    break
            except Exception:
                time.sleep(0.25)
        check("服务按 PORT=8029 启动并通过 /api/health", healthy)
        if not healthy:
            return
        status, data = request(base, "POST", "/api/auth/login", {"username": "admin", "password": ADMIN_PW})
        admin_token = data.get("token", "") if status == 200 else ""
        check("管理员可用 MOYUN_ADMIN_PASSWORD 登录", status == 200 and bool(admin_token))
        status, data = request(base, "POST", "/api/auth/login", {"username": "admin", "password": "Admin@123456"})
        check("本地默认管理员密码在云端应失效", status == 401 and not data.get("ok"))
        status, data = request(base, "POST", "/api/auth/login", {"username": "demo", "password": DEMO_PW})
        check("演示用户可用 MOYUN_DEMO_PASSWORD 登录", status == 200 and bool(data.get("token")))
        status, data = request(base, "GET", "/api/home")
        check("首页 API 正常（云端新库自动 seed）", status == 200 and data.get("stats", {}).get("nodes") == 398
              and data.get("stats", {}).get("relations") == 791)
        status, data = request(base, "POST", "/api/qa", {"question": "贾宝玉的父亲是谁？"}, token=admin_token)
        check("问答 API 正常（本地图谱）", status == 200 and "贾政" in data.get("answer", "") and data.get("source") == "local")
    finally:
        try:
            proc.terminate()
            log, _ = proc.communicate(timeout=8)
        except Exception:
            proc.kill()
            try:
                log, _ = proc.communicate(timeout=5)
            except Exception:
                pass
    print("  ---- 服务器启动日志（截取前 12 行）----")
    for line in (log or "").splitlines()[:12]:
        print("  " + line)
    check("启动日志不打印管理员 / 演示用户密码", ADMIN_PW not in (log or "") and DEMO_PW not in (log or ""))
    check("启动日志不打印 API Key", TEST_LLM_KEY not in (log or ""))
    check("启动日志显示监听地址与 DeepSeek 状态",
          "监听地址：127.0.0.1:8029" in (log or "") and "DeepSeek 增强：未启用" in (log or ""))


def main() -> int:
    print("墨韵 · 云部署模式冒烟测试")
    part_db_and_llm_limit()
    part_server_env()
    passed = sum(1 for _, ok, _ in CHECKS if ok)
    print(f"\n结果：{passed} / {len(CHECKS)} 项通过")
    for p in (TEST_DB, SERVER_DB):
        clean(p)
    return 0 if passed == len(CHECKS) else 1


if __name__ == "__main__":
    raise SystemExit(main())
