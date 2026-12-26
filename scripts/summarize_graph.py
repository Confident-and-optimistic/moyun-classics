# -*- coding: utf-8 -*-
from pathlib import Path
from collections import defaultdict, Counter
import json

root = Path(__file__).resolve().parents[1] / "data" / "triples"
for f in sorted(root.glob("*.txt")):
    nodes = {}
    rels = set()
    out = defaultdict(list)
    inc = defaultdict(list)
    rows = []
    for line in f.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        a, b, r, c1, c2 = line.split(",")
        nodes[a] = c1
        nodes[b] = c2
        rows.append((a, b, r))
        rels.add((a, b, r))
        out[a].append((r, b))
        inc[b].append((r, a))
    print("\n===", f.stem, "nodes", len(nodes), "rows", len(rows), "unique rel", len(rels), "dupes", len(rows) - len(rels))
    deg = Counter()
    for a, b, r in rels:
        deg[a] += 1
        deg[b] += 1
    for n, d in deg.most_common(16):
        print(f"  {n} [{nodes[n]}] deg={d}  → {', '.join(f'{r}:{b}' for r, b in out[n])}")
    print("  ALL:", " ".join(sorted(nodes)))
