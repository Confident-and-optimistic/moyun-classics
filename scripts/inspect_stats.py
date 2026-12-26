# -*- coding: utf-8 -*-
"""打印仪表盘所需的原始统计数据，便于校验接口口径。"""
import sqlite3
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
c = sqlite3.connect(Path(__file__).resolve().parents[1] / "data" / "sdmz.db")
queries = {
    "login_by_month": "select substr(created_at,1,7), count(*), sum(success) from login_logs group by 1 order by 1",
    "users_by_month": "select substr(created_at,1,7), count(*) from users group by 1 order by 1",
    "login_by_user_month": "select substr(last_login_at,1,7), count(*) from users group by 1 order by 1",
    "regions": "select region,count(*) from users group by region order by 2 desc,1",
    "jobs": "select job,count(*) from users group by job order by 2 desc,1",
    "genders": "select gender,count(*) from users group by gender order by 1",
    "qa_demand": "select * from qa_demand order by count desc limit 10",
    "users_time": "select min(created_at), max(created_at), min(last_login_at), max(last_login_at) from users",
    "role_heat": "select name, sum(count) c from qa_demand group by name order by c desc limit 10",
}
for name, sql in queries.items():
    print(f"-- {name} --")
    for row in c.execute(sql):
        print(tuple(row))
