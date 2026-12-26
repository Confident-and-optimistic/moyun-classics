# -*- coding: utf-8 -*-
"""从原项目 sdmz.sql 中提取不含个人身份信息的聚合统计。

只读取 tb_qa_log（人物名、作品名、日期），生成 data/seed_metrics.json，
用于启动时初始化问答热度与演示数据。不读取、不保存原用户表里的手机号、
身份证号、邮箱等个人身份信息。
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SQL = Path(r"C:\Users\17298\Desktop\新建文件夹\计算机设计大赛\可视化源码\sdmz.sql")
BOOK_BY_NAME = {"红楼梦": "hongloumeng", "三国演义": "sanguoyanyi", "水浒传": "shuihuzhuan", "西游记": "xiyouji"}


def main() -> None:
    sql_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SQL
    text = sql_path.read_text(encoding="utf-8", errors="ignore")
    rows = re.findall(
        r"INSERT INTO `tb_qa_log` \(`id`, `name`, `source`, `cdate`\) VALUES \(\d+, '([^']*)', '([^']*)', '[^']*'\);",
        text,
    )
    by_person: dict[str, Counter] = defaultdict(Counter)
    by_book: Counter = Counter()
    for name, source in rows:
        book = BOOK_BY_NAME.get(source)
        if not book:
            continue
        by_book[book] += 1
        by_person[book][name] += 1

    # 明确忽略的异常/无法对应图谱的测试性词条，仅作展示归一化处理
    out = {
        "source": "sdmz.sql · tb_qa_log（仅聚合统计）",
        "total_records": sum(by_book.values()),
        "work_heat": dict(by_book),
        "person_demand": {
            book: [{"name": name, "count": count} for name, count in counter.most_common()]
            for book, counter in by_person.items()
        },
    }
    target = ROOT / "data" / "seed_metrics.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("rows:", len(rows), "total:", out["total_records"])
    print("work_heat:", out["work_heat"])
    for book, items in out["person_demand"].items():
        print(book, items[:8])


if __name__ == "__main__":
    main()
