# -*- coding: utf-8 -*-
"""开发期小工具：查看某人物的一跳三元组与双向覆盖情况。"""
import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
DB = Path(__file__).resolve().parents[1] / "data" / "sdmz.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
name = sys.argv[1] if len(sys.argv) > 1 else "贾宝玉"
rows = conn.execute(
    """SELECT a.name AS source, b.name AS target, r.relation AS relation
       FROM relations r JOIN nodes a ON a.id=r.source_id JOIN nodes b ON b.id=r.target_id
       WHERE a.name=? OR b.name=? ORDER BY r.id""",
    (name, name),
).fetchall()
for r in rows:
    print(f"{r['source']} -> {r['target']} : {r['relation']}")
print("total", len(rows))
