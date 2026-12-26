# -*- coding: utf-8 -*-
"""墨韵平台 HTTP 服务：标准库 ThreadingHTTPServer，同时托管 JSON API 与静态 SPA。"""
from __future__ import annotations

import argparse
import json
import mimetypes
import os
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from . import db
from .api import Api, ApiError

ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = (ROOT / "static").resolve()
MAX_BODY = 4 * 1024 * 1024
API = Api()

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "MoyunPlatform/1.0"
    sys_version = ""

    # ---- helpers -----------------------------------------------------
    def log_message(self, fmt, *args):
        # 高频静态请求不刷屏，仅记录 API 与异常
        if getattr(self, "_quiet_log", False):
            return
        sys.stdout.write("[%s] %s %s\n" % (time.strftime("%H:%M:%S"), self.address_string(), fmt % args))
        sys.stdout.flush()

    def _send(self, status: int, payload: bytes, content_type: str, cache: str = "no-store", extra: dict | None = None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def _json(self, status: int, obj):
        payload = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self._send(status, payload, "application/json; charset=utf-8")

    def _read_body(self) -> dict:
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError:
            raise ApiError(400, "无效的请求长度")
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ApiError(413, "请求内容过大（最大 4MB）")
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            raise ApiError(400, "请求内容不是有效的 JSON")
        if not isinstance(body, dict):
            raise ApiError(400, "请求内容需为 JSON 对象")
        return body

    def _token(self):
        auth = self.headers.get("Authorization", "")
        if auth:
            return auth
        return None

    def _serve_static(self, rel: str):
        if not rel:
            rel = "index.html"
        candidate = (STATIC_DIR / rel).resolve()
        if STATIC_DIR != candidate and STATIC_DIR not in candidate.parents:
            self._json(403, {"ok": False, "error": "禁止访问"})
            return
        if not candidate.is_file():
            self._json(404, {"ok": False, "error": "文件不存在"})
            return
        ctype = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "image/svg+xml"):
            ctype += "; charset=utf-8"
        data = candidate.read_bytes()
        self._quiet_log = True
        # 应用脚本 / 样式与入口页每次重新验证，避免重新部署后浏览器仍执行上一版 JS；
        # 体积较大的第三方库与图片继续短时缓存。
        if candidate.name in ("echarts.min.js", "echarts-wordcloud.min.js"):
            cache = "public, max-age=86400"
        elif candidate.name == "index.html" or candidate.name.endswith((".js", ".css")):
            cache = "no-cache"
        else:
            cache = "public, max-age=3600"
        self._send(200, data, ctype, cache)

    def _handle(self, method: str):
        self._quiet_log = True
        started = time.time()
        parsed = urlsplit(self.path)
        path = parsed.path
        query = {k: v[-1] for k, v in parse_qs(parsed.query, keep_blank_values=True).items()}
        if path.startswith("/api/") or path == "/api":
            try:
                body = self._read_body() if method in ("POST", "PUT", "PATCH") else {}
                result = API.dispatch(
                    method, path, query, body, self._token(),
                    ip=self.client_address[0] if self.client_address else "",
                    ua=self.headers.get("User-Agent", ""),
                )
                self._json(200, {"ok": True, **result} if isinstance(result, dict) else {"ok": True, "data": result})
            except ApiError as exc:
                self._json(exc.status, {"ok": False, "error": exc.message})
            except Exception as exc:  # pragma: no cover
                traceback.print_exc()
                self._json(500, {"ok": False, "error": "服务器开小差了，请稍后重试"})
            finally:
                sys.stdout.write("[api] %-6s %-34s %4dms\n" % (method, path, int((time.time() - started) * 1000)))
                sys.stdout.flush()
            return
        if method in ("GET", "HEAD"):
            if path == "/favicon.ico":
                path = "/static/assets/favicon.svg"
            rel = "index.html" if path in ("/", "") else (path[len("/static/"):] if path.startswith("/static/") else None)
            if rel is not None:
                self._serve_static(rel)
                return
            # SPA 路径回退（无扩展名的前端路由）
            if "." not in Path(unquote(path)).name:
                self._serve_static("index.html")
                return
            self._json(404, {"ok": False, "error": "资源不存在"})
            return
        self._json(405, {"ok": False, "error": "请求方法不支持"})

    def do_GET(self):
        self._handle("GET")

    def do_HEAD(self):
        self._handle("HEAD")

    def do_POST(self):
        self._handle("POST")

    def do_PUT(self):
        self._handle("PUT")

    def do_DELETE(self):
        self._handle("DELETE")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "GET, HEAD, POST, PUT, DELETE, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        # 浏览器关闭标签页 / 刷新时，读取请求行可能遇到客户端重置连接；
        # 这是本机开发服务器的正常噪声，不打印堆栈。
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


def main(argv=None):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    # 本地默认 127.0.0.1:8000；Render 等托管平台会注入 PORT / HOST。
    env_host = (os.environ.get("MOYUN_HOST") or os.environ.get("HOST") or "127.0.0.1").strip()
    env_port_raw = (os.environ.get("MOYUN_PORT") or os.environ.get("PORT") or "8000").strip()
    try:
        env_port = int(env_port_raw)
    except ValueError:
        env_port = 8000
    parser = argparse.ArgumentParser(description="墨韵 · 四大名著智能问答与分析平台")
    parser.add_argument("--host", default=env_host)
    parser.add_argument("--port", type=int, default=env_port)
    parser.add_argument("--open", action="store_true", help="启动后自动打开浏览器")
    parser.add_argument("--reset-db", action="store_true", help="重置演示数据后再启动（慎用）")
    args = parser.parse_args(argv)
    db.init_db(reset=args.reset_db, quiet=True)
    httpd = Server((args.host, args.port), Handler)
    display_host = "127.0.0.1" if args.host in ("0.0.0.0", "::", "") else args.host
    url = f"http://{display_host}:{args.port}"
    print("=" * 62)
    print("  墨韵 · 四大名著智能问答与分析平台")
    print(f"  监听地址：{args.host}:{args.port}")
    print(f"  访问地址：{url}")
    print("  管理员：admin    演示用户：demo（密码见 README 或部署环境变量）")
    if os.environ.get("MOYUN_ADMIN_PASSWORD"):
        print("  管理员密码：已由 MOYUN_ADMIN_PASSWORD 提供")
    elif os.environ.get("RENDER"):
        print("  ⚠ 未检测到 MOYUN_ADMIN_PASSWORD，云端仍使用本地默认管理员密码，请尽快在托管平台设置！")
    else:
        print("  本地默认密码：admin / Admin@123456    demo / Demo@123456")
    if os.environ.get("DEEPSEEK_API_KEY") or os.environ.get("OPENAI_API_KEY"):
        _limit_text = (os.environ.get("MOYUN_LLM_DAILY_LIMIT") or "").strip()
        print("  DeepSeek 增强：已启用" + (f"（每日上限 {_limit_text} 次）" if _limit_text and _limit_text != "0" else ""))
    else:
        print("  DeepSeek 增强：未启用（本地图谱问答正常可用）")
    print("  按 Ctrl+C 停止服务")
    print("=" * 62)
    if args.open:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
