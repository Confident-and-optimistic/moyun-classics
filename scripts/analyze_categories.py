# -*- coding: utf-8 -*-
from pathlib import Path
from collections import defaultdict, Counter

root = Path(__file__).resolve().parents[1] / "data" / "triples"
for f in sorted(root.glob("*.txt")):
    cats = defaultdict(Counter)
    rows = []
    for line in f.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        parts = line.split(",")
        if len(parts) != 5:
            print("BAD", f.name, line)
            continue
        a, b, r, c1, c2 = parts
        rows.append((a, b, r, c1, c2))
        cats[a][c1] += 1
        cats[b][c2] += 1
    conflicts = {n: dict(c) for n, c in cats.items() if len(c) > 1}
    print(f.name, "rows", len(rows), "nodes", len(cats), "conflicts", len(conflicts))
    for n, c in list(conflicts.items())[:12]:
        print("  ", n, c)
    allc = Counter(v for c in cats.values() for v in c)
    print("  cats:", dict(allc))
