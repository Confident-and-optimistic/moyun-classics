# -*- coding: utf-8 -*-
"""打印若干人物的原始关系边，用于校对图谱方向与问答证据。"""
import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
db = Path(__file__).resolve().parents[1] / "data" / "sdmz.db"
c = sqlite3.connect(db)
c.row_factory = sqlite3.Row
for who in sys.argv[1:] or ["贾宝玉", "武松", "贾政"]:
    print(f"--{who}--")
    rows = c.execute(
        "select s.name as a, r.relation as rel, t.name as b from relations r "
        "join nodes s on s.id=r.source_id join nodes t on t.id=r.target_id "
        "where (s.name=? or t.name=?) order by s.name, r.relation",
        (who, who),
    )
    for r in rows:
        print(f"{r['a']} -> {r['b']} : {r['rel']}")
