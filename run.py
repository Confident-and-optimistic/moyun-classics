# -*- coding: utf-8 -*-
"""一键启动墨韵平台：python run.py [--port 8000] [--open]"""
import os
import sys


def _ensure_utf8():
    os.environ.setdefault("PYTHONUTF8", "1")
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


if __name__ == "__main__":
    _ensure_utf8()
    from sdmz.server import main

    main()
