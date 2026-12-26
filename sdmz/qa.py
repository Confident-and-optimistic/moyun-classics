# -*- coding: utf-8 -*-
"""墨韵问答引擎：本地图谱关系推理 + 人物档案 + 名著导读 + 可选 DeepSeek 增强。

设计原则：
1. 凡是图谱/档案能回答的问题，给出可核对的依据（三元组原文、人物档案、名著导读）；
2. 图谱没有的关系不猜测，明确说明“暂未收录”；
3. 不依赖第三方 Python 包；在配置 DEEPSEEK_API_KEY 后，可对本地无结果的问题走大模型增强。
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque

from . import content as C
from . import db

SUGGESTION_LABELS = [s["label"] for s in C.SUGGESTED_QUESTIONS]
AUTO_SUGGESTIONS = [s["label"] for s in C.SUGGESTED_QUESTIONS]

# 常见口语化关系词 → 规范化关系组（补充内容模块的 RELATION_QUERY_GROUPS）
EXTRA_REL_TERMS = {
    "知己": ["朋友"],
    "知音": ["朋友"],
    "死党": ["朋友", "兄弟"],
    "闺蜜": ["好友", "姐妹"],
    "发小": ["朋友", "兄弟"],
    "对头": ["对手", "敌人"],
    "冤家": ["敌人", "对手"],
    "靠山": ["上级", "主人", "主公"],
    "顶头上司": ["上级"],
    "师父": ["师傅"],
    "恩师": ["师傅"],
    "爱人": ["夫妻", "妻子", "丈夫"],
    "伴侣": ["夫妻"],
}

ABILITY_NOTES = {
    "孙悟空": ["七十二般变化", "筋斗云（一个筋斗十万八千里）", "如意金箍棒（重一万三千五百斤）", "火眼金睛（八卦炉中炼成）", "拔毫毛变化分身"],
    "猪八戒": ["三十六般变化", "九齿钉耙", "水性极好，曾在天河掌管水军"],
    "沙僧": ["降妖宝杖", "水性出众", "曾为卷帘大将，稳重耐劳"],
    "唐僧": ["慈悲坚定的取经信念", "紧箍咒（约束悟空）", "以德行感化徒弟与沿途众人"],
    "哪吒": ["三头六臂", "乾坤圈", "混天绫", "风火轮", "火尖枪"],
    "二郎神": ["七十二般变化", "第三只眼（额间神目）", "哮天犬", "三尖两刃刀"],
    "红孩儿": ["三昧真火", "口吐三昧真火、鼻喷浓烟"],
    "铁扇公主": ["芭蕉扇（一扇熄火、二扇生风、三扇下雨）"],
    "白骨精": ["三次变化：村姑、老妇、老翁，善用离间计"],
    "牛魔王": ["七十二般变化", "力大无穷，善使混铁棍"],
    "观音菩萨": ["杨柳枝与净瓶", "点化与救苦之能"],
}

BOOK_MENTIONS = [
    ("红楼梦", "hongloumeng"), ("石头记", "hongloumeng"), ("三国演义", "sanguoyanyi"),
    ("三国", "sanguoyanyi"), ("水浒传", "shuihuzhuan"), ("水浒", "shuihuzhuan"),
    ("西游记", "xiyouji"), ("西游", "xiyouji"),
]
BOOK_MENTIONS.sort(key=lambda x: len(x[0]), reverse=True)

# 从 INVERSE_GROUPS 反推：哪些关系组的逆是当前组
REVERSE_INVERSE: dict[str, list[str]] = defaultdict(list)
for _k, _vs in C.INVERSE_GROUPS.items():
    for _v in _vs:
        REVERSE_INVERSE[_v].append(_k)

REL_TERM_GROUPS: dict[str, list[str]] = {}
for _term, _gs in C.RELATION_QUERY_GROUPS.items():
    REL_TERM_GROUPS[_term] = list(_gs)
for _term, _gs in EXTRA_REL_TERMS.items():
    REL_TERM_GROUPS.setdefault(_term, list(_gs))
REL_TERM_NAMES = sorted(REL_TERM_GROUPS.keys(), key=len, reverse=True)

BOOK_KEYS = list(C.BOOKS.keys())
HOME_BOOK_KEYS = list(C.HOME_ORDER)


def _dedupe(items):
    out = []
    seen = set()
    for x in items:
        if x not in seen:
            seen.add(x)
            out.append(x)
    return out


def _squash(text: str) -> str:
    text = re.sub(r"[\s《》〈〉「」『』“”‘’\"'？?。，,、；;：:！!（）()【】\[\]·—\-…~～]+", "", text or "")
    return text.lower()


def _book_name(key: str) -> str:
    return C.BOOKS[key]["name"]


def _inverse_groups(groups) -> list[str]:
    out = []
    for g in groups:
        # 先使用内容模块中显式、经过校对的逆关系。
        # 只有缺失逆映射的组（如“孩子”“父母”）才从值的反向索引补齐，
        # 否则“哥哥→弟弟”再叠加“弟弟←嫂子”的反推会把兄弟误标成嫂子。
        if g == "嫂子":
            out.extend(["小叔子", "小姑子"])
        elif g in C.INVERSE_GROUPS:
            out.extend(C.INVERSE_GROUPS[g])
        else:
            out.extend(REVERSE_INVERSE.get(g, []))
    return _dedupe(out)


def _sibling_fallback(raw: str) -> list[str]:
    """图谱只记录“兄弟/姐妹”而未标注长幼时，对哥哥/姐姐等问法做保底。"""
    if raw in ("哥哥", "兄长", "长兄", "大哥", "兄"):
        return ["兄弟"]
    if raw in ("弟弟", "弟", "兄弟"):
        return ["兄弟"]
    if raw in ("姐姐", "长姐", "大姐", "姐"):
        return ["姐妹"]
    if raw in ("妹妹", "妹", "姐妹"):
        return ["姐妹"]
    return []


class Graph:
    """一次问答使用的图谱快照。"""

    def __init__(self, conn):
        self.nodes: list[dict] = []
        self.node_by_name: dict[str, dict] = {}
        self.nodes_by_book: dict[str, list[dict]] = defaultdict(list)
        for row in conn.execute("SELECT id, name, book_key, category FROM nodes ORDER BY id"):
            n = dict(row)
            self.nodes.append(n)
            self.node_by_name[n["name"]] = n
            self.nodes_by_book[n["book_key"]].append(n)

        self.edges: list[dict] = []
        self.by_pair: dict[tuple[str, str], list[dict]] = defaultdict(list)
        self.undirected: dict[str, list[tuple[str, dict]]] = defaultdict(list)
        self.adj = defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
        # adj[subject][group][other] = {(raw_rel, statement), ...}
        for row in conn.execute(
            """SELECT r.id, a.name AS source, b.name AS target, r.relation AS relation
               FROM relations r JOIN nodes a ON a.id = r.source_id JOIN nodes b ON b.id = r.target_id
               ORDER BY r.id"""
        ):
            e = dict(row)
            self.edges.append(e)
            self.by_pair[(e["source"], e["target"])].append(e)
            self.undirected[e["source"]].append((e["target"], e))
            self.undirected[e["target"]].append((e["source"], e))
            g = C.LABEL_TO_GROUP.get(e["relation"], "关联")
            statement = f"{e['source']} 是 {e['target']} 的{e['relation']}"
            # 三元组 A,B,rel 的语义：A 是 B 的 rel
            self.adj[e["target"]][g][e["source"]].add((e["relation"], statement))
            # 反向推理：B 是 A 的 <inverse(rel)>
            invs = _inverse_groups([g]) or ["关联"]
            for ig in invs:
                self.adj[e["source"]][ig][e["target"]].add((e["relation"], statement))
        self._degree: dict[str, int] = defaultdict(int)
        for e in self.edges:
            self._degree[e["source"]] += 1
            self._degree[e["target"]] += 1

    # ---------- 图查询辅助 ----------
    def degree(self, name: str) -> int:
        return self._degree.get(name, 0)

    def book_of(self, name: str) -> str | None:
        node = self.node_by_name.get(name)
        return node["book_key"] if node else None

    def between(self, a: str, b: str) -> list[dict]:
        out = []
        seen = set()
        for e in self.by_pair.get((a, b), []) + self.by_pair.get((b, a), []):
            key = (e["source"], e["target"], e["relation"])
            if key in seen:
                continue
            seen.add(key)
            out.append(e)
        return out

    def top_groups(self, name: str, limit: int = 12):
        """按关系组汇总 name 的直接关系（含正向与反向推理），返回 [(group, [others])]。"""
        items = []
        for g, other_map in self.adj.get(name, {}).items():
            others = sorted(x for x in other_map.keys() if x != name)
            if others:
                items.append((g, others))
        items.sort(key=lambda x: (-len(x[1]), x[0]))
        return items[:limit]

    def top_neighbors(self, name: str, limit: int = 5):
        counts = defaultdict(int)
        for e in self.edges:
            if e["source"] == name:
                counts[e["target"]] += 1
            elif e["target"] == name:
                counts[e["source"]] += 1
        return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]

    def top_degree(self, book_key: str | None = None, limit: int = 10):
        rows = [n for n in self.nodes if book_key is None or n["book_key"] == book_key]
        rows.sort(key=lambda n: (-self.degree(n["name"]), n["name"]))
        return [(n["name"], self.degree(n["name"])) for n in rows[:limit]]

    def shortest_path(self, a: str, b: str, max_depth: int = 4):
        """无向最短关联路径。返回 {"nodes": [...], "edges": [...]}；无路径返回 None。"""
        if a not in self.node_by_name or b not in self.node_by_name:
            return None
        if a == b:
            return {"nodes": [a], "edges": []}
        parent = {a: None}
        pedge = {}
        depth = {a: 0}
        q = deque([a])
        while q:
            cur = q.popleft()
            if depth[cur] >= max_depth:
                continue
            for nbr, e in self.undirected.get(cur, []):
                if nbr in parent:
                    continue
                parent[nbr] = cur
                pedge[nbr] = e
                depth[nbr] = depth[cur] + 1
                if nbr == b:
                    nodes = [b]
                    edges = [pedge[b]]
                    node = parent[b]
                    while node != a:
                        nodes.append(node)
                        edges.append(pedge[node])
                        node = parent[node]
                    nodes.append(a)
                    nodes.reverse()
                    edges.reverse()
                    return {"nodes": nodes, "edges": edges}
                q.append(nbr)
        return None


class QAService:
    def __init__(self):
        self._llm_warned = False
        self._llm_limit_warned = False

    # ============================================================
    # 输入解析
    # ============================================================
    @staticmethod
    def _clean(question: str) -> str:
        q = (question or "").strip()
        q = re.sub(r"\s+", " ", q)
        q = re.sub(r"^(请问|想请问|想问一下|问一下|我想知道|请教一下|请告诉我)[，,：:\s]*", "", q)
        return q[:500]

    def _detect_entities(self, q: str, graph: Graph):
        """返回 (按出现顺序的规范人物名, 占用区间列表[(start,end)], 别名匹配映射)。"""
        mapping: dict[str, str] = {n: n for n in graph.node_by_name}
        for alias, target in C.CHARACTER_ALIASES.items():
            if len(alias) >= 2 and alias not in mapping and target in graph.node_by_name:
                mapping[alias] = target
        cands = sorted(mapping.keys(), key=len, reverse=True)
        taken = [False] * len(q)
        found = []
        for cand in cands:
            start = 0
            while True:
                i = q.find(cand, start)
                if i < 0:
                    break
                if not any(taken[i:i + len(cand)]):
                    for k in range(i, i + len(cand)):
                        taken[k] = True
                    found.append((i, i + len(cand), mapping[cand]))
                start = i + 1
        found.sort()
        entities, spans = [], []
        for a, b, name in found:
            spans.append((a, b))
            if name not in entities:
                entities.append(name)
        return entities, spans

    @staticmethod
    def _detect_books(q: str):
        taken = [False] * len(q)
        found = []
        for text, key in BOOK_MENTIONS:
            start = 0
            while True:
                i = q.find(text, start)
                if i < 0:
                    break
                if not any(taken[i:i + len(text)]):
                    for k in range(i, i + len(text)):
                        taken[k] = True
                    found.append((i, key))
                start = i + 1
        found.sort()
        books, spans = [], []
        for pos, key in found:
            # 找到对应的文本长度（最长匹配）
            length = max((len(t) for t, k in BOOK_MENTIONS if k == key and q.startswith(t, pos)), default=0)
            spans.append((pos, pos + length))
            if key not in books:
                books.append(key)
        return books, spans

    @staticmethod
    def _extract_terms(q: str, ignore_spans):
        masked = list(q)
        for a, b in ignore_spans:
            for i in range(a, min(b, len(masked))):
                masked[i] = "□"
        masked = "".join(masked)
        taken = [False] * len(q)
        matches = []
        for term in REL_TERM_NAMES:
            start = 0
            while True:
                i = masked.find(term, start)
                if i < 0:
                    break
                if not any(taken[i:i + len(term)]):
                    for k in range(i, i + len(term)):
                        taken[k] = True
                    matches.append({"pos": i, "raw": term, "groups": list(REL_TERM_GROUPS[term])})
                start = i + 1
        matches.sort(key=lambda x: x["pos"])
        return matches

    @staticmethod
    def _match_faq(q: str):
        qf = _squash(q)
        for f in C.FAQ_ENTRIES:
            needs = f.get("needs") or []
            if needs and all(_squash(x) in qf for x in needs):
                return f
            for group in f.get("needs_any") or []:
                if group and all(_squash(x) in qf for x in group):
                    return f
        return None

    # ============================================================
    # 对外入口
    # ============================================================
    def answer(self, conn, question: str) -> dict:
        q = self._clean(question)
        if not q:
            raise ValueError("问题不能为空")
        graph = Graph(conn)

        # 1. 身份与使用帮助（必须先于 FAQ / 实体识别）
        r = self._answer_identity(q)
        if r:
            return self._pack(r, q, graph)
        # 2. 常见问题 / 情节赏析
        faq = self._match_faq(q)
        if faq:
            return self._pack(self._faq_result(faq), q, graph)
        # 3. 解析实体、书目
        entities, ent_spans = self._detect_entities(q, graph)
        books, book_spans = self._detect_books(q)
        ignore = ent_spans + book_spans
        terms = self._extract_terms(q, ignore)
        qf = _squash(q)
        compare_marker = any(m in qf for m in C.COMPARE_MARKERS)
        pair_marker = any(m in qf for m in C.RELATION_QUESTION_MARKERS) or any(
            m in q for m in ("和谁", "跟谁", "与谁", "哪些人", "认识谁", "叫谁", "与何人")
        )
        aspect_words = ("性格", "特点", "形象", "为人", "品格", "是怎样的人", "什么样的人", "结局", "命运", "归宿", "下场", "怎么死", "去世", "事迹", "故事", "经历", "生平", "做过什么", "本领", "能力", "法术", "技能", "武功", "绝技")
        has_aspect = any(w in q for w in aspect_words)

        # 4. 比较意图
        if compare_marker or (len(entities) >= 2 and has_aspect and not terms) or (
            len(entities) >= 2 and "谁" in q and ("更" in q or "最" in q) and not terms
        ):
            if len(entities) >= 2:
                return self._pack(self._compare_characters(graph, entities[:2], q), q, graph)
            if len(books) >= 2 or ("四大名著" in q or "四部名著" in q or "四部作品" in q):
                keys = books if len(books) == 2 else HOME_BOOK_KEYS
                return self._pack(self._compare_books(keys, q), q, graph)

        # 5. 人物关系对（A 和 B 是什么关系）
        if len(entities) >= 2:
            if not terms or pair_marker:
                return self._pack(self._pair_relation(graph, entities[0], entities[1], q), q, graph)
            # 有多个实体且有明确关系词：若句中有“分别”，对每个实体各算一次；否则默认首实体
            if "分别" in q:
                return self._pack(self._relation_multi_entities(graph, entities, terms, q), q, graph)

        # 6. 关系直查 / 链式推理
        if terms and entities:
            return self._pack(self._answer_relation(graph, q, entities, ent_spans, terms), q, graph)

        # 7. 实体 + 关系问法（如“贾宝玉认识谁”“贾宝玉有哪些关系”）
        if len(entities) == 1 and (pair_marker or any(w in q for w in ("认识谁", "和谁", "跟谁", "与谁", "哪些人", "关系", "联系", "关联"))):
            return self._pack(self._neighbors(graph, entities[0], q), q, graph)

        # 8. 单人物档案
        if len(entities) >= 1 and (len(entities) == 1 or not terms):
            return self._pack(self._character(graph, entities[0], q), q, graph)

        # 9. 人物排行榜类问题（谁的朋友最多 / 谁的关系最多）
        if not entities and ("最多" in q or "最广" in q or "最密切" in q or "最好" in q or "最铁" in q):
            if terms or "关系" in q:
                rk = self._ranking(graph, q, books[0] if books else None, terms)
                if rk:
                    return self._pack(rk, q, graph)

        # 10. “最……”评价类问题
        if not entities and any(w in q for w in ("最厉害", "最强", "最聪明", "最受欢迎", "最有名", "最喜欢", "最勇", "最善", "最厉害", "最牛", "最伟大")):
            return self._pack(self._superlative(conn, graph, q, books[0] if books else None), q, graph)

        # 11. 书目问题（单本 / 四部总览）
        if books:
            return self._pack(self._book(graph, books[0], q), q, graph)
        if "四大名著" in q or "四部名著" in q or "古典四大" in q:
            return self._pack(self._four_overview(q), q, graph)

        # 12. 作者问题
        author_result = self._author(q, books)
        if author_result:
            return self._pack(author_result, q, graph)

        # 13. 本地无结果 → 可选 DeepSeek 增强 → 兜底引导
        local = self._fallback(q, graph, entities, books)
        llm = self._try_llm(conn, graph, q, local)
        if llm:
            return self._pack(llm, q, graph)
        return self._pack(local, q, graph)

    def _pack(self, r: dict, q: str, graph: Graph | None = None) -> dict:
        """统一补全返回结构，并生成 3 条不重复的推荐追问。"""
        entities = r.get("entities")
        if entities is None:
            entities = []
        book_keys = r.get("book_keys") or []
        book_key = r.get("book_key") or (book_keys[0] if book_keys else None)
        refs = r.get("refs") or []
        suggestions = _dedupe(r.get("suggestions") or [])
        qn = _squash(q)
        suggestions = [s for s in suggestions if _squash(s) != qn and s]
        for s in AUTO_SUGGESTIONS:
            if len(suggestions) >= 3:
                break
            if _squash(s) != qn and s not in suggestions:
                suggestions.append(s)
        for s in AUTO_SUGGESTIONS:
            if len(suggestions) >= 3:
                break
            if s not in suggestions:
                suggestions.append(s)
        return {
            "answer": r["answer"],
            "intent": r.get("intent", "general"),
            "source": r.get("source", "local"),
            "entities": entities,
            "book_key": book_key,
            "book_keys": book_keys,
            "refs": refs,
            "suggestions": suggestions[:3],
        }

    # ============================================================
    # 身份 / 帮助
    # ============================================================
    def _answer_identity(self, q: str):
        qf = _squash(q)
        identity_keys = ("你是谁", "你叫什么", "你的名字", "自我介绍", "介绍一下你", "介绍下你", "你是什么ai", "你是什么助手", "你是机器人吗", "whoareyou")
        if any(k in qf for k in identity_keys):
            answer = (
                "我是 **墨韵**，一个专注中国四大名著的 AI 导读者。\n\n"
                "我以 **人物关系知识图谱** 为骨架，以 **原著情节、人物档案与名著导读** 为血肉，可以陪你：\n\n"
                "- **问人物**：贾宝玉的父亲是谁、莺儿是谁、诸葛亮的一生……\n"
                "- **探关系**：林黛玉和薛宝钗是什么关系、贾宝玉的父亲的妻子是谁……\n"
                "- **读名著**：四部作品的主要内容、作者、主题与经典情节……\n"
                "- **作比较**：林黛玉与薛宝钗、贾宝玉与西门庆……\n"
                "- **看数据**：知识图谱、角色词云、人物热度与平台分析大屏。\n\n"
                "我优先依据内置知识库与图谱作答，并会附上关系依据或人物档案出处；图谱没有收录的内容，我不会凭猜测补写。\n\n"
                "你想先聊哪一位人物，或从哪一部名著开始？"
            )
            return {
                "answer": answer, "intent": "identity", "refs": [{"label": "墨韵 · 平台导读助手", "kind": "kb"}],
                "suggestions": ["你能做什么？", "贾宝玉的父亲是谁？", "《西游记》主要讲了什么？"],
            }
        capability_keys = ("你能做什么", "你会什么", "你能干什么", "有什么功能", "怎么用", "如何使用", "使用说明", "怎么提问", "可以问什么", "帮助", "使用帮助", "功能")
        if any(k in qf for k in capability_keys):
            answer = (
                "我是 **墨韵**，可以用四种方式陪读者走进四大名著：\n\n"
                "1. **人物档案**：试着问「介绍一下林黛玉」「莺儿是谁」「孙悟空有哪些本领」。\n"
                "2. **关系推理**：试着问「贾宝玉的父亲是谁」「贾宝玉的父亲的妻子是谁」「林黛玉和薛宝钗是什么关系」。\n"
                "3. **情节与比较**：试着问「三打白骨精」「比较林黛玉和薛宝钗」「《西游记》主要讲了什么」。\n"
                "4. **图谱与数据探索**：打开左侧的「知识图谱」「词云」「数据大屏」，查看人物关系网络与人物热度；管理员还能在「知识管理」中维护节点与关系。\n\n"
                "**提问小贴士**：尽量带上完整人物名与关系词（如“的父亲”“的妻子”“的师父”），答案会更准确；也可以直接点击回答下方的推荐问题。"
            )
            return {
                "answer": answer, "intent": "help", "refs": [{"label": "使用帮助", "kind": "kb"}],
                "suggestions": ["贾宝玉的父亲是谁？", "林黛玉和薛宝钗是什么关系？", "《西游记》主要讲了什么？"],
            }
        greetings = {"你好", "您好", "hi", "hello", "嗨", "哈喽", "早上好", "上午好", "下午好", "晚上好", "在吗", "嗨喽"}
        if qf in greetings or (len(qf) <= 10 and any(qf.startswith(g) for g in ("你好", "您好", "嗨", "哈喽", "hello", "hi"))):
            answer = (
                "你好，我是 **墨韵**，很高兴与你一起重读四大名著。\n\n"
                "今天想从哪一本开始？可以问我一个具体的问题，例如：\n"
                "- 「贾宝玉的父亲是谁？」\n"
                "- 「莺儿是谁？」\n"
                "- 「林黛玉和薛宝钗是什么关系？」\n"
                "- 「《西游记》主要讲了什么？」"
            )
            return {
                "answer": answer, "intent": "greeting", "refs": [{"label": "墨韵 · 平台导读助手", "kind": "kb"}],
                "suggestions": ["介绍一下你自己", "贾宝玉的父亲是谁？", "《西游记》主要讲了什么？"],
            }
        return None

    # ============================================================
    # FAQ / 情节
    # ============================================================
    @staticmethod
    def _faq_result(faq: dict) -> dict:
        refs = list(faq.get("refs") or [])
        refs.append({"label": f"常见问题 · {faq.get('title', '')}", "kind": "kb"})
        return {
            "answer": faq["answer"],
            "intent": "faq",
            "refs": refs,
            "book_keys": list(faq.get("book_keys") or []),
            "book_key": (faq.get("book_keys") or [None])[0],
            "suggestions": list(faq.get("suggestions") or []),
        }

    # ============================================================
    # 关系：单跳、链式、并行、逆问
    # ============================================================
    @staticmethod
    def _branches(q: str, matches: list[dict]):
        branches = []
        cur = []
        prev_end = None
        for m in matches:
            if prev_end is not None:
                gap = q[prev_end:m["pos"]]
                joined = any(tok in gap for tok in ("和", "与", "及", "、", "以及", "还有", "或"))
                if joined and "的" not in gap:
                    branches.append(cur)
                    cur = [m]
                else:
                    cur.append(m)
            else:
                cur = [m]
            prev_end = m["pos"] + len(m["raw"])
        if cur:
            branches.append(cur)
        return branches

    @staticmethod
    def _walk(graph: Graph, start: str, branch: list[dict]):
        """沿一个关系分支逐跳查询，返回 [(final, steps)]；steps 每项含 from/term/to/evidence。"""
        states = [{"node": start, "path": [start], "steps": []}]
        for term in branch:
            nxt = []
            seen_state = set()
            for st in states:
                for g in term["groups"]:
                    for obj, ev in graph.adj.get(st["node"], {}).get(g, {}).items():
                        if obj in st["path"]:
                            continue
                        step = {
                            "from": st["node"], "term": term["raw"], "to": obj,
                            "evidence": sorted(s for _, s in ev),
                        }
                        key = (st["node"], obj, term["raw"], tuple(st["path"]))
                        if key in seen_state:
                            continue
                        seen_state.add(key)
                        nxt.append({"node": obj, "path": st["path"] + [obj], "steps": st["steps"] + [step]})
            # 长幼未标注的保底：哥哥/姐姐/弟弟/妹妹 查不到时，尝试“兄弟/姐妹”
            if not nxt:
                for fg in _sibling_fallback(term["raw"]):
                    for st in states:
                        for obj, ev in graph.adj.get(st["node"], {}).get(fg, {}).items():
                            if obj in st["path"]:
                                continue
                            step = {
                                "from": st["node"], "term": term["raw"], "to": obj,
                                "evidence": sorted(s for _, s in ev), "fallback": fg,
                            }
                            key = (st["node"], obj, fg, tuple(st["path"]))
                            if key in seen_state:
                                continue
                            seen_state.add(key)
                            nxt.append({"node": obj, "path": st["path"] + [obj], "steps": st["steps"] + [step]})
            states = nxt
            if not states:
                break
        # 去重：同一 final 保留第一条路径
        out, seen = [], set()
        for st in states:
            if st["node"] not in seen:
                seen.add(st["node"])
                out.append(st)
        return out

    def _relation_evidence_block(self, statements, limit: int = 12) -> str:
        if not statements:
            return ""
        uniq = _dedupe(statements)
        lines = [f"- {s}" for s in uniq[:limit]]
        if len(uniq) > limit:
            lines.append(f"- ……另有 {len(uniq) - limit} 条依据，可在知识图谱中查看")
        return "**图谱依据**\n" + "\n".join(lines)

    @staticmethod
    def _fallback_note(branch_outputs) -> str:
        fbs = []
        for bo in branch_outputs:
            for st in bo.get("states", []):
                for step in st.get("steps", []):
                    if step.get("fallback") and step["fallback"] not in fbs:
                        fbs.append(step["fallback"])
        if not fbs:
            return ""
        return "\n\n> 注：图谱没有标注人物间的长幼次序，以上按原图记录的「" + "、".join(fbs) + "」关系列出。"

    def _answer_relation(self, graph: Graph, q: str, entities: list[str], ent_spans, terms: list[dict]) -> dict:
        first_term_pos = terms[0]["pos"]
        # 实体按首次出现位置排序，用于判断“X 的 R”与“谁 R 是 X”的提问方向
        ent_positions = self._entity_positions(graph, q)
        before_ents = [n for pos, n in ent_positions if pos < first_term_pos]
        start = before_ents[0] if before_ents else entities[0]
        start_pos = next((pos for pos, n in ent_positions if n == start), 0)

        # 判断是否为反向问法
        inverse = False
        qf = _squash(q)
        if "是谁的" in qf and start_pos < first_term_pos:
            inverse = True
        elif not before_ents and "谁" in q and "是" in q:
            inverse = True

        branches = self._branches(q, terms)

        # 反向问法：X 是谁的 R / 谁的 R 是 X
        if inverse and len(branches) == 1 and len(branches[0]) == 1:
            term = branches[0][0]
            invs = _inverse_groups(term["groups"])
            results = []
            evidence = []
            for g in invs:
                for obj, ev in graph.adj.get(start, {}).get(g, {}).items():
                    if obj == start:
                        continue
                    if obj not in [x[0] for x in results]:
                        results.append((obj, []))
                    idx = [x[0] for x in results].index(obj)
                    results[idx][1].extend(sorted(s for _, s in ev))
            names = [x[0] for x in results]
            if names:
                for _, ev in results:
                    evidence.extend(ev)
                if len(names) == 1:
                    answer = f"根据知识图谱，**{start}** 是 **{names[0]}** 的 **{term['raw']}**。"
                else:
                    answer = f"根据知识图谱，**{start}** 是 **{'、'.join(names)}** 的 **{term['raw']}**。"
                ev_block = self._relation_evidence_block(evidence)
                if ev_block:
                    answer += "\n\n" + ev_block
                suggestions = []
                if len(names) == 1 and names[0] in graph.node_by_name:
                    suggestions.append(f"介绍一下{names[0]}")
                suggestions += [f"{start}和谁关系最密切？", f"{start}有哪些关系？"]
                return {
                    "answer": answer, "intent": "relation",
                    "entities": entities,
                    "refs": [{"label": f"知识图谱 · {start} 的{term['raw']}关系", "kind": "graph"}],
                    "book_key": graph.book_of(start), "book_keys": [graph.book_of(start)] if graph.book_of(start) else [],
                    "suggestions": suggestions,
                }
            return self._relation_no_result(graph, start, term["raw"], [], entities)

        # 正向：逐分支计算
        branch_outputs = []
        all_targets = []
        for branch in branches:
            states = self._walk(graph, start, branch)
            raw_label = " → ".join(t["raw"] for t in branch)
            names = [st["node"] for st in states]
            all_targets.extend(names)
            branch_outputs.append({"label": raw_label, "states": states, "names": names, "branch": branch})

        if not any(bo["names"] for bo in branch_outputs):
            raw_label = " → ".join(t["raw"] for t in branches[0])
            return self._relation_no_result(graph, start, raw_label, graph.top_groups(start, limit=12), entities)

        book_keys = _dedupe([graph.book_of(start)] + [graph.book_of(n) for n in all_targets if graph.book_of(n)])
        refs = [{"label": f"知识图谱 · {start} 的关系查询", "kind": "graph"}]
        suggestions = []
        if len(all_targets) == 1 and all_targets[0] in graph.node_by_name:
            suggestions.append(f"介绍一下{all_targets[0]}")
        suggestions += [f"{start}和谁关系最密切？", f"{start}有哪些关系？"]

        # 单分支单跳：最自然的直答
        if len(branch_outputs) == 1 and len(branch_outputs[0]["branch"]) == 1:
            bo = branch_outputs[0]
            raw = bo["branch"][0]["raw"]
            names = bo["names"]
            ev = []
            for st in bo["states"]:
                ev.extend(st["steps"][-1]["evidence"])
            ev_block = self._relation_evidence_block(ev)
            fb_groups = _dedupe(step.get("fallback") for st in bo["states"] for step in st["steps"] if step.get("fallback"))
            if fb_groups:
                answer = (
                    f"图谱没有标注长幼次序。按原图记录的「{fb_groups[0]}」关系，"
                    f"与 **{start}** 相关的有 **{len(names)}** 位：**{'、'.join(names)}**。"
                )
            elif len(names) == 1:
                answer = f"根据知识图谱，**{start}** 的 **{raw}** 是 **{names[0]}**。"
            else:
                answer = f"根据知识图谱，**{start}** 的 **{raw}** 有 **{len(names)}** 个：**{'、'.join(names)}**。"
            if ev_block:
                answer += "\n\n" + ev_block
            answer += self._fallback_note(branch_outputs)
            return {
                "answer": answer, "intent": "relation", "entities": entities,
                "refs": refs, "book_key": graph.book_of(start), "book_keys": book_keys, "suggestions": suggestions,
            }

        # 单分支多跳链式
        if len(branch_outputs) == 1:
            bo = branch_outputs[0]
            names = bo["names"]
            chain_label = " → ".join(t["raw"] for t in bo["branch"])
            answer = f"根据知识图谱，从 **{start}** 出发，沿「{chain_label}」逐层查询，结果为：**{'、'.join(names)}**。\n\n**推理路径**\n"
            path_lines = []
            for st in bo["states"][:4]:
                segs = []
                for step in st["steps"]:
                    ev = step["evidence"][0] if step["evidence"] else ""
                    segs.append(f"{step['from']} 的{step['term']} → {step['to']}（{ev}）")
                path_lines.append("- " + "；".join(segs))
            if len(bo["states"]) > 4:
                path_lines.append(f"- ……另有 {len(bo['states']) - 4} 条路径，可在知识图谱中查看")
            answer += "\n".join(path_lines)
            answer += self._fallback_note(branch_outputs)
            return {
                "answer": answer, "intent": "relation_path", "entities": entities,
                "refs": refs, "book_key": graph.book_of(start), "book_keys": book_keys, "suggestions": suggestions,
            }

        # 多分支（并列关系）
        lines = [f"根据知识图谱，**{start}** 的相关关系如下："]
        ev_all = []
        details = []
        for bo in branch_outputs:
            if bo["names"]:
                lines.append(f"- **{bo['label']}**：{'、'.join(bo['names'])}")
            else:
                lines.append(f"- **{bo['label']}**：暂无收录记录")
            for st in bo["states"]:
                ev_all.extend(st["steps"][-1]["evidence"])
                if len(bo["branch"]) > 1:
                    segs = []
                    for step in st["steps"]:
                        ev = step["evidence"][0] if step["evidence"] else ""
                        segs.append(f"{step['from']} 的{step['term']} → {step['to']}（{ev}）")
                    details.append("- " + "；".join(segs))
        answer = "\n".join(lines)
        ev_block = self._relation_evidence_block(ev_all)
        if ev_block:
            answer += "\n\n" + ev_block
        if details:
            answer += "\n\n**推理路径**\n" + "\n".join(details[:5])
        answer += self._fallback_note(branch_outputs)
        return {
            "answer": answer, "intent": "relation", "entities": entities,
            "refs": refs, "book_key": graph.book_of(start), "book_keys": book_keys, "suggestions": suggestions,
        }

    def _entity_positions(self, graph: Graph, q: str):
        """返回按出现顺序的 [(start_pos, canonical)]（与 _detect_entities 一致）。"""
        mapping: dict[str, str] = {n: n for n in graph.node_by_name}
        for alias, target in C.CHARACTER_ALIASES.items():
            if len(alias) >= 2 and alias not in mapping and target in graph.node_by_name:
                mapping[alias] = target
        cands = sorted(mapping.keys(), key=len, reverse=True)
        taken = [False] * len(q)
        found = []
        for cand in cands:
            start = 0
            while True:
                i = q.find(cand, start)
                if i < 0:
                    break
                if not any(taken[i:i + len(cand)]):
                    for k in range(i, i + len(cand)):
                        taken[k] = True
                    found.append((i, mapping[cand]))
                start = i + 1
        found.sort()
        # 保持实体在第一次出现的位置
        out, seen_pos = [], set()
        for pos, name in found:
            if pos not in seen_pos:
                seen_pos.add(pos)
                out.append((pos, name))
        return out

    def _entity_names_in_span_order(self, entities, ent_spans, q):
        # 兼容旧调用；实际仍由 _entity_positions 决定顺序
        out = []
        for a, b in sorted(ent_spans):
            for n in entities:
                if n in q[a:b]:
                    out.append(n)
                    break
        return out

    def _relation_no_result(self, graph: Graph, start: str, raw: str, top_groups, entities) -> dict:
        hint = ""
        if top_groups:
            tip = "、".join(g for g, _ in top_groups[:6])
            hint = f"\n\n目前图谱中与 **{start}** 直接相关的关系类型有：{tip}。可以换个关系词再试，例如「{start}的{top_groups[0][0]}是谁？」"
        answer = (
            f"根据现有知识图谱，暂未找到 **{start}** 的 **{raw}** 关系记录。\n\n"
            "图谱目前共收录 398 个实体、791 条人物关系，可能尚未覆盖这一细节；我不会在缺少依据时为你编造关系。"
            + hint
        )
        return {
            "answer": answer, "intent": "relation", "entities": entities,
            "refs": [{"label": "知识图谱 · 未匹配到关系", "kind": "graph"}],
            "book_key": graph.book_of(start), "book_keys": [graph.book_of(start)] if graph.book_of(start) else [],
            "suggestions": [f"{start}有哪些关系？", f"{start}和谁关系最密切？", "介绍一下贾宝玉"],
        }

    def _relation_multi_entities(self, graph: Graph, entities: list[str], terms: list[dict], q: str) -> dict:
        lines = ["根据知识图谱，分别查询结果如下："]
        ev_all = []
        for ent in entities[:4]:
            parts = []
            for t in terms[:2]:
                names = []
                for g in t["groups"]:
                    for obj, ev in graph.adj.get(ent, {}).get(g, {}).items():
                        if obj not in names:
                            names.append(obj)
                        ev_all.extend(s for _, s in ev)
                if names:
                    parts.append(f"{t['raw']}：{'、'.join(names)}")
                else:
                    parts.append(f"{t['raw']}：暂无记录")
            lines.append(f"- **{ent}**：" + "；".join(parts))
        answer = "\n".join(lines)
        ev = self._relation_evidence_block(ev_all)
        if ev:
            answer += "\n\n" + ev
        return {
            "answer": answer, "intent": "relation", "entities": entities,
            "refs": [{"label": "知识图谱 · 批量关系查询", "kind": "graph"}],
            "book_key": graph.book_of(entities[0]), "book_keys": _dedupe([graph.book_of(e) for e in entities if graph.book_of(e)]),
            "suggestions": [f"介绍一下{entities[0]}", f"{entities[0]}和谁关系最密切？"],
        }

    # ============================================================
    # 关系对 / 关联路径
    # ============================================================
    def _pair_relation(self, graph: Graph, a: str, b: str, q: str) -> dict:
        direct = graph.between(a, b)
        ba = graph.book_of(a)
        bb = graph.book_of(b)
        same_book = ba == bb
        refs = [{"label": f"知识图谱 · {a} 与 {b}", "kind": "graph"}]
        suggestions = [f"介绍一下{a}", f"介绍一下{b}", f"比较{a}和{b}"]
        entities = [a, b]
        if direct:
            ev_lines = []
            rels = []
            for e in direct:
                stmt = f"{e['source']} 是 {e['target']} 的{e['relation']}"
                ev_lines.append(f"- {stmt}")
                if e["relation"] not in rels:
                    rels.append(e["relation"])
            answer = f"从知识图谱来看，**{a}** 与 **{b}** 之间有直接关系：**{'、'.join(rels)}**。\n\n**图谱依据**\n" + "\n".join(ev_lines)
            return {
                "answer": answer, "intent": "relation_path", "entities": entities, "refs": refs,
                "book_key": ba or bb, "book_keys": _dedupe([ba, bb]),
                "suggestions": suggestions,
            }
        path = graph.shortest_path(a, b, max_depth=4)
        if path and len(path["edges"]) >= 2:
            lines = []
            for e in path["edges"]:
                lines.append(f"- {e['source']} 是 {e['target']} 的{e['relation']}")
            chain = " → ".join(path["nodes"])
            answer = (
                f"从知识图谱来看，**{a}** 与 **{b}** 没有直接相连的关系，但可以通过 **{len(path['edges'])} 步**关联起来：\n\n"
                f"**{chain}**\n\n**路径依据**\n" + "\n".join(lines)
            )
            if len(path["edges"]) >= 3:
                answer += "\n\n> 这条路径较长，仅表示图谱上的间接连接，不等同于原著中两人的直接关系。"
            return {
                "answer": answer, "intent": "relation_path", "entities": entities, "refs": refs,
                "book_key": ba or bb, "book_keys": _dedupe([ba, bb]),
                "suggestions": suggestions,
            }
        # 无路径：分别给出各自的核心关系，避免无话可说
        def brief(name):
            gs = graph.top_groups(name, limit=4)
            return "；".join(f"{g}：{'、'.join(ns[:3])}" for g, ns in gs) if gs else "暂无收录"
        answer = (
            f"从知识图谱来看，**{a}** 与 **{b}** 之间没有直接关系，四步以内也未找到关联路径。\n\n"
            f"- **{a}** 的主要关系：{brief(a)}\n- **{b}** 的主要关系：{brief(b)}\n\n"
            "图谱的边主要来自人物关系的三元组抽取；如果两人在原著中有间接交集但未入图，这里就无法推断出来。可以分别问「{a}有哪些关系？」或「{b}有哪些关系？」。"
        )
        return {
            "answer": answer, "intent": "relation_path", "entities": entities, "refs": refs,
            "book_key": ba or bb, "book_keys": _dedupe([ba, bb]), "suggestions": suggestions,
        }

    # ============================================================
    # 邻居概览 / 榜单
    # ============================================================
    def _neighbors(self, graph: Graph, name: str, q: str) -> dict:
        degree = graph.degree(name)
        top = graph.top_neighbors(name, 6)
        best = any(w in q for w in ("最密切", "最好", "最铁", "最多", "最深", "关系最"))
        raw_groups = graph.top_groups(name, limit=100)
        groups, seen_people = [], set()
        for g, ns in raw_groups:
            # “父母”已包含“父亲/母亲”，“妻子”已包含“妾”时，不再重复列出子集
            if set(ns) <= seen_people:
                continue
            groups.append((g, ns))
            seen_people.update(ns)
        groups = groups[:14]
        refs = [{"label": f"知识图谱 · {name} 的直接关系", "kind": "graph"}]
        suggestions = [f"介绍一下{name}", f"{name}的父亲是谁？" if name in ("贾宝玉", "林黛玉", "薛宝钗", "孙悟空") else f"{name}有哪些故事？", f"{name}的朋友有哪些？"]
        if best:
            if not top:
                return self._relation_no_result(graph, name, "关系", [], [name])
            items = "、".join(f"**{n}**（{c} 条直接关系）" for n, c in top[:5])
            answer = (
                f"如果以知识图谱中的直接关系数量来衡量，与 **{name}** 关联最密切的人物是：\n\n{items}。\n\n"
                "这里的“密切”只是图谱结构指标（直接相连的关系条数），并不等同于原著中的情感亲疏。"
            )
        else:
            if not groups:
                return self._relation_no_result(graph, name, "关系", [], [name])
            lines = [f"知识图谱中与 **{name}** 直接相关的关系统计共 **{degree}** 条，按关系类型汇总如下："]
            for g, ns in groups:
                if len(ns) > 8:
                    lines.append(f"- **{g}**（{len(ns)}）：{'、'.join(ns[:8])} 等")
                else:
                    lines.append(f"- **{g}**：{'、'.join(ns)}")
            if len(groups) >= 14:
                lines.append("- ……更多关系可在「知识图谱」中查看")
            answer = "\n".join(lines)
        return {
            "answer": answer, "intent": "neighbor", "entities": [name], "refs": refs,
            "book_key": graph.book_of(name), "book_keys": [graph.book_of(name)] if graph.book_of(name) else [],
            "suggestions": suggestions,
        }

    def _ranking(self, graph: Graph, q: str, book_key: str | None, terms: list[dict]) -> dict:
        groups = _dedupe([g for t in terms for g in t["groups"]])
        candidates = [n["name"] for n in graph.nodes if not book_key or n["book_key"] == book_key]
        rows = []
        for name in candidates:
            if groups:
                others = set()
                for g in groups:
                    others.update(o for o in graph.adj.get(name, {}).get(g, {}) if o != name)
                # 仅统计关系组可被反向推断的情况；若组为空，则跳过
                cnt = len(others)
            else:
                cnt = graph.degree(name)
            if cnt > 0:
                rows.append((name, cnt))
        if not rows:
            return None
        rows.sort(key=lambda x: (-x[1], x[0]))
        top = rows[:8]
        label = terms[0]["raw"] if terms else ""
        scope = f"《{_book_name(book_key)}》" if book_key else "知识图谱"
        items = "、".join(f"**{n}**（{c}）" for n, c in top)
        if label:
            title = f"按{scope}中的直接关系统计，**{label}** 最多的人物是："
            note = f"> 统计口径：以图谱中与「{label}」相关的直接关系数量计，未做文学价值排序；《三国演义》《水浒传》等人物众多，榜单只反映图谱结构。"
        else:
            title = f"按{scope}中的直接关系数量，关系最多的前 {len(top)} 位人物是："
            note = "> 统计口径：以图谱中与人物直接相连的原始关系条数计（正反两条记录分别计数），仅反映图谱结构，不代表文学价值或原著地位。"
        answer = f"{title}\n\n{items}。\n\n{note}"
        return {
            "answer": answer, "intent": "ranking", "entities": [],
            "refs": [{"label": f"知识图谱 · {label}关系统计", "kind": "graph"}],
            "book_key": book_key, "book_keys": [book_key] if book_key else [],
            "suggestions": ["谁的关系最多？", "谁的朋友最多？", "介绍一下贾宝玉"],
        }

    def _superlative(self, conn, graph: Graph, q: str, book_key: str | None) -> dict:
        scope = f"《{_book_name(book_key)}》" if book_key else "四大名著"
        top_degree = graph.top_degree(book_key, 5)
        # 历史提问热度
        rows = []
        try:
            if book_key:
                rows = conn.execute(
                    "SELECT name, count FROM qa_demand WHERE book_key=? ORDER BY count DESC, name LIMIT 5", (book_key,)
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT name, SUM(count) AS count FROM qa_demand GROUP BY name ORDER BY count DESC, name LIMIT 5"
                ).fetchall()
        except Exception:
            rows = []
        demand_text = "、".join(f"{r['name']}（{r['count']} 次）" for r in rows) if rows else "暂无足够记录"
        degree_text = "、".join(f"**{n}**（{d} 条关系）" for n, d in top_degree)
        answer = (
            f"“{scope}里谁最……”是一个没有唯一标准答案的文学评价问题，不同读者会给出不同答案。与其下定论，不如看看两组可核对的线索：\n\n"
            f"- **图谱连接度**（与多少条人物关系直接相连）：{degree_text}\n"
            f"- **历史提问热度**（平台读者最常问到的人物）：{demand_text}\n\n"
            "连接度高说明人物处在关系网络的枢纽位置，提问热度则反映读者关注点。真正“最”怎样，还需要你回到原著里判断。"
        )
        return {
            "answer": answer, "intent": "ranking", "entities": [],
            "refs": [{"label": "知识图谱 · 人物连接度", "kind": "graph"}, {"label": "匿名问答热度统计", "kind": "stats"}],
            "book_key": book_key, "book_keys": [book_key] if book_key else [],
            "suggestions": [f"《{_book_name(book_key)}》主要讲了什么？" if book_key else "《西游记》主要讲了什么？", "介绍一下贾宝玉", "谁的关系最多？"],
        }

    # ============================================================
    # 人物档案
    # ============================================================
    @staticmethod
    def _find_note(name: str):
        for bk, notes in C.CHARACTER_NOTES.items():
            if name in notes:
                return bk, notes[name]
        return None, None

    def _relation_brief(self, graph: Graph, name: str, max_groups: int = 7) -> str:
        groups = graph.top_groups(name, limit=max_groups)
        parts = []
        for g, ns in groups:
            short = "、".join(ns[:5]) + (" 等" if len(ns) > 5 else "")
            parts.append(f"**{g}**：{short}")
        return "；".join(parts)

    def _character(self, graph: Graph, name: str, q: str) -> dict:
        node = graph.node_by_name.get(name)
        bk = graph.book_of(name)
        if not node or not bk:
            return {"answer": f"知识图谱中暂未收录「{name}」这一人物。", "intent": "character", "entities": [name],
                    "refs": [], "suggestions": [f"介绍一下{name}", "《西游记》主要讲了什么？"]}
        book = C.BOOKS.get(bk, {"name": bk, "name_short": bk})
        _, note = self._find_note(name)
        aspect = "default"
        if any(w in q for w in ("性格", "特点", "形象", "为人", "品格", "是怎样的人", "什么样的人")):
            aspect = "traits"
        elif any(w in q for w in ("结局", "命运", "归宿", "下场", "怎么死", "去世", "最后怎么样")):
            aspect = "fate"
        elif any(w in q for w in ("事迹", "故事", "经历", "生平", "做过什么", "有哪些事")):
            aspect = "events"
        elif any(w in q for w in ("本领", "能力", "法术", "技能", "武功", "绝技")):
            aspect = "ability"

        refs = [{"label": f"人物档案 · {name}", "kind": "note"}, {"label": f"知识图谱 · {name} 的 {graph.degree(name)} 条直接关系", "kind": "graph"}]
        suggestions = [f"介绍一下{name}", f"{name}和谁关系最密切？", f"《{book['name']}》主要讲了什么？"]
        if note:
            rel_brief = self._relation_brief(graph, name, 6)
            if aspect == "traits":
                answer = (
                    f"### {name} · 性格底色\n\n"
                    f"**{note['traits']}**\n\n{note['bio']}\n\n"
                    "**性格在故事中的体现**\n" + "\n".join(f"- {e}" for e in note["events"][:4]) +
                    (f"\n\n**图谱关系速览**：{rel_brief}" if rel_brief else "")
                )
                suggestions = [f"{name}有哪些故事？", f"{name}的结局是什么？", f"介绍一下{name}"]
            elif aspect == "fate":
                answer = (
                    f"### {name} · 命运与结局\n\n**{note['fate']}**\n\n"
                    f"{note['bio']}\n\n"
                    f"**图谱关系速览**：{rel_brief}" if rel_brief else f"### {name} · 命运与结局\n\n**{note['fate']}**\n\n{note['bio']}"
                )
                suggestions = [f"介绍一下{name}", f"{name}的性格特点是什么？", f"《{book['name']}》主要讲了什么？"]
            elif aspect == "events":
                answer = (
                    f"### {name} · 关键经历\n\n"
                    + "\n".join(f"{i + 1}. {e}" for i, e in enumerate(note["events"])) +
                    f"\n\n**人物结局**：{note['fate']}\n\n"
                    f"**图谱关系速览**：{rel_brief}"
                )
                suggestions = [f"介绍一下{name}", f"{name}的性格特点是什么？", f"{name}和谁关系最密切？"]
            elif aspect == "ability":
                abilities = ABILITY_NOTES.get(name)
                if abilities:
                    abl = "\n".join(f"- {a}" for a in abilities)
                    answer = f"### {name} 的本领\n\n结合原著情节，{name}最突出的本领与依仗有：\n\n{abl}\n\n**人物档案**：{note['bio']}\n\n**图谱关系速览**：{rel_brief}"
                else:
                    answer = f"### {name} 的能力与本事\n\n人物档案没有单列“本领”条目，但从其经历可见：\n\n{note['bio']}\n\n**关键经历**\n" + "\n".join(f"- {e}" for e in note["events"][:4]) + f"\n\n**图谱关系速览**：{rel_brief}"
                suggestions = [f"介绍一下{name}", f"{name}有哪些故事？", f"{name}和谁关系最密切？"]
            else:
                answer = (
                    f"### {name}\n\n"
                    f"> **{note['epithet']}** · 《{book['name']}》\n\n"
                    f"{note['bio']}\n\n"
                    f"**性格特点**：{note['traits']}\n\n"
                    "**关键经历**\n" + "\n".join(f"- {e}" for e in note["events"]) +
                    f"\n\n**人物结局**：{note['fate']}\n\n"
                    f"**图谱关系速览**：{rel_brief}\n\n"
                    f"> 想看更完整的关系网络？可在「知识图谱」中搜索「{name}」。"
                )
        else:
            # 图谱里存在，但人物小传未收录：基于图谱如实作答
            rel_brief = self._relation_brief(graph, name, 10)
            answer = (
                f"### {name} · 《{book['name']}》\n\n"
                f"**{name}** 是《{book['name']}》知识图谱中的「{node['category']}」类实体。\n\n"
                f"本地人物小传暂未单独收录 {name}，以下信息来自图谱中的 **{graph.degree(name)} 条**直接关系：\n\n"
                f"{rel_brief or '图谱中暂无该人物的关系记录。'}\n\n"
                "想进一步了解，可以继续问 TA 的具体关系，或查看「知识图谱」中的邻接节点。"
            )
            suggestions = [f"{name}和谁关系最密切？", f"{name}有哪些关系？", f"《{book['name']}》主要讲了什么？"]

        return {
            "answer": answer, "intent": "character", "entities": [name], "refs": refs,
            "book_key": bk, "book_keys": [bk], "suggestions": suggestions,
        }

    # ============================================================
    # 比较
    # ============================================================
    def _compare_characters(self, graph: Graph, names: list[str], q: str) -> dict:
        a, b = names[0], names[1]
        bka, bkb = graph.book_of(a), graph.book_of(b)
        _, na = self._find_note(a)
        _, nb = self._find_note(b)
        ba = C.BOOKS.get(bka, {"name": bka or "未知"})
        bb = C.BOOKS.get(bkb, {"name": bkb or "未知"})
        refs = [{"label": f"人物档案 · {a}、{b}", "kind": "note"}, {"label": f"知识图谱 · {a} 与 {b}", "kind": "graph"}]

        def one(name, note, bk, book):
            if note:
                return f"- **{name}**（《{book['name']}》· {note.get('epithet', '')}）：{note.get('bio', '')}"
            return f"- **{name}**（《{book['name']}》· {graph.node_by_name[name]['category'] if name in graph.node_by_name else '图谱人物'}）：图谱中直接关系 {graph.degree(name)} 条。"

        lines = [f"### {a} 与 {b}：一场跨时空的对照", "", "**先认识两个人**", one(a, na, bka, ba), one(b, nb, bkb, bb), ""]
        if na and nb:
            lines += [
                "**性格底色**",
                f"- **{a}**：{na['traits']}",
                f"- **{b}**：{nb['traits']}",
                "",
                "**命运走向**",
                f"- **{a}**：{na['fate']}",
                f"- **{b}**：{nb['fate']}",
                "",
            ]
            # 相同点：只陈述可稳妥推出的事实
            same = []
            if bka == bkb:
                same.append(f"同属《{ba['name']}》的人物群像，命运都与同一部作品的主题脉络紧密相连。")
            else:
                same.append(f"分别来自《{ba['name']}》与《{bb['name']}》，都是中国古典小说人物画廊中极具辨识度的形象。")
            same.append("都具有鲜明的性格标签与清晰的命运弧线，是值得对读的文学形象。")
            lines += ["**相同点**", *[f"- {s}" for s in same], ""]
            # 不同点：基于档案字段
            lines += [
                "**主要差异**",
                f"- **出身与处境**：{a} —— {na['bio'][:48]}……；{b} —— {nb['bio'][:48]}……",
                f"- **性格与选择**：{a} 偏向“{na['traits']}”，{b} 偏向“{nb['traits']}”。",
                f"- **结局意味**：{a} 的结局落脚于“{na['fate']}”；{b} 则是“{nb['fate']}”。",
                "",
            ]
        else:
            # 其中至少一位没有小传，用图谱结构对照
            ga = graph.top_groups(a, 5)
            gb = graph.top_groups(b, 5)
            ga_text = "；".join(g + "：" + "、".join(ns[:4]) for g, ns in ga) or "暂无"
            gb_text = "；".join(g + "：" + "、".join(ns[:4]) for g, ns in gb) or "暂无"
            lines += [
                "**图谱结构对照**",
                f"- **{a}** 的核心关系：{ga_text}",
                f"- **{b}** 的核心关系：{gb_text}",
                "",
                "两人之中至少一位暂未收录人物小传，因此这里只从图谱结构做对照，不展开性格评价。",
                "",
            ]
        # 用图谱补充两人关系
        direct = graph.between(a, b)
        if direct:
            lines.append("**图谱中的直接关系**：" + "；".join(f"{e['source']} 是 {e['target']} 的{e['relation']}" for e in direct) + "。")
        else:
            path = graph.shortest_path(a, b, 4)
            if path and len(path["edges"]) >= 2:
                lines.append("**图谱中的关联路径**：" + " → ".join(path["nodes"]) + f"（{len(path['edges'])} 步）。")
            else:
                lines.append("**图谱中暂无直接关系**：两人分属不同的关系网络。")
        lines += ["", "> 人物评价没有唯一答案。以上对照只摘取档案与图谱中的事实，不等同于“高下之分”。"]
        answer = "\n".join(lines)
        return {
            "answer": answer, "intent": "compare", "entities": [a, b], "refs": refs,
            "book_key": bka or bkb, "book_keys": _dedupe([bka, bkb]),
            "suggestions": [f"介绍一下{a}", f"介绍一下{b}", f"{a}和{b}是什么关系？"],
        }

    def _compare_books(self, keys: list[str], q: str) -> dict:
        if len(keys) != 2:
            keys = HOME_BOOK_KEYS
        if len(keys) == 2:
            a, b = C.BOOKS[keys[0]], C.BOOKS[keys[1]]
            lines = [
                f"### 《{a['name']}》 与 《{b['name']}》 对照", "",
                "**基本盘**",
                f"- **《{a['name']}》**：{a['dynasty']} · {a['author']} · {a['genre']} · {a['chapters']}",
                f"- **《{b['name']}》**：{b['dynasty']} · {b['author']} · {b['genre']} · {b['chapters']}", "",
                "**各自主旨**",
                f"- **《{a['name']}》**：{'；'.join(a['themes'])}。",
                f"- **《{b['name']}》**：{'；'.join(b['themes'])}。", "",
                "**经典情节**",
                f"- **《{a['name']}》**：{'、'.join(a['episodes'])}",
                f"- **《{b['name']}》**：{'、'.join(b['episodes'])}", "",
                "**一句话区别**",
                f"- {a['desc']}",
                f"- {b['desc']}", "",
                "> 对照只为帮助建立整体印象，经典的价值并不在“谁高谁低”。",
            ]
            answer = "\n".join(lines)
            return {
                "answer": answer, "intent": "compare", "refs": [{"label": f"名著导读 · 《{a['name']}》《{b['name']}》", "kind": "book"}],
                "book_key": keys[0], "book_keys": keys,
                "suggestions": [f"《{a['name']}》主要讲了什么？", f"《{b['name']}》主要讲了什么？", f"《{a['name']}》的作者是谁？"],
            }
        # 四部总览式比较
        lines = ["### 四大名著的共同点与各自侧重", "", "**共同点**",
                 "- 都是中国传统章回体小说的巅峰之作，以宏阔的社会人生图景和鲜活的人物群像影响至今。",
                 "- 都善于在“情节—人物—命运”的交织中追问忠义、情爱、自由、成长等共同命题。", "",
                 "**各自的精神坐标**"]
        for k in HOME_BOOK_KEYS:
            b = C.BOOKS[k]
            lines.append(f"- **《{b['name']}》**（{b['dynasty']}·{b['author']}）：{'；'.join(b['themes'])}。")
        lines += ["", "**叙事气质**",
                  "- 《三国演义》：历史演义，群雄逐鹿，重在谋略与天下大势。",
                  "- 《水浒传》：英雄传奇，逼上梁山，重在义气与反抗。",
                  "- 《西游记》：神魔想象，西天取经，重在修心与成长。",
                  "- 《红楼梦》：世情小说，大观园兴衰，重在爱情、家族与女性命运。", "",
                  "> 四部作品合称“四大名著”，但各有各的读法；先挑一部最打动你的，读进去，再回头对读，会更有滋味。"]
        return {
            "answer": "\n".join(lines), "intent": "compare",
            "refs": [{"label": "名著导读 · 四大名著总览", "kind": "book"}],
            "book_keys": HOME_BOOK_KEYS, "book_key": None,
            "suggestions": ["《红楼梦》主要讲了什么？", "《西游记》主要讲了什么？", "四大名著的作者分别是谁？"],
        }

    # ============================================================
    # 书目
    # ============================================================
    def _book(self, graph: Graph, key: str, q: str) -> dict:
        b = C.BOOKS[key]
        refs = [{"label": f"名著导读 · 《{b['name']}》", "kind": "book"}]
        name = b["name"]
        suggestions = [f"《{name}》的作者是谁？", f"《{name}》的主要人物有哪些？", f"《{name}》有哪些经典情节？"]
        if any(w in q for w in ("作者", "谁写", "谁著", "成书", "写的")):
            answer = (
                f"**{b['author']}** 是《{name}》的作者（{b['dynasty']}）。\n\n"
                f"《{name}》是{b['genre']}，全书{b['chapters']}。{b['summary']}\n\n"
                "> 关于成书过程：古典长篇小说多经历“世代累积、文人写定”的过程，这里依据通行署名介绍。"
            )
            intent = "book_author"
        elif any(w in q for w in ("多少回", "几回", "回数", "多少章", "篇幅")):
            answer = f"《{name}》全书共 **{b['chapters']}**，体裁为{b['genre']}。\n\n> 不同版本的回数略有差异，以上采用通行本口径。"
            intent = "book_info"
        elif any(w in q for w in ("主要人物", "哪些人物", "人物有", "哪些角色", "主角", "主人公", "谁最重要")):
            top = graph.top_degree(key, 10)
            items = "、".join(f"**{n}**（{d} 条关系）" for n, d in top)
            notes = [n for n in (C.CHARACTER_NOTES.get(key) or {}) if n in graph.node_by_name]
            answer = (
                f"《{name}》人物众多。按知识图谱中的关系连接度来看，核心人物有：\n\n{items}。\n\n"
                f"人物档案已收录：{'、'.join(notes)}。\n\n"
                "> 连接度高不等于“最重要”，但它能帮助快速找到关系网络的枢纽。完整关系可在「知识图谱」中按书名筛选查看。"
            )
            intent = "book_people"
        elif any(w in q for w in ("情节", "名场面", "桥段", "哪些故事", "精彩")):
            eps = "\n".join(f"{i + 1}. {e}" for i, e in enumerate(b["episodes"]))
            answer = f"《{name}》的经典情节，可以从这几幕读起：\n\n{eps}\n\n{b['reading']}"
            intent = "book_plot"
        elif any(w in q for w in ("主题", "思想", "主旨", "内涵", "想表达", "精神")):
            answer = (
                f"《{name}》的核心主题，可以从三个层面来读：\n\n"
                + "\n".join(f"- {t}" for t in b["themes"]) +
                f"\n\n{b['summary']}\n\n**阅读提示**：{b['reading']}"
            )
            intent = "book_theme"
        else:
            answer = (
                f"### 《{name}》\n\n"
                f"> {b['tagline']}\n> —— {b['tagline_source']}\n\n"
                f"- **作者**：{b['dynasty']} · {b['author']}\n"
                f"- **体裁**：{b['genre']}\n"
                f"- **篇幅**：{b['chapters']}\n"
                f"- **主题关键词**：{'、'.join(b['themes'])}\n\n"
                f"{b['summary']}\n\n"
                f"**经典情节**：{'、'.join(b['episodes'])}\n\n"
                f"**阅读提示**：{b['reading']}"
            )
            intent = "book"
        return {
            "answer": answer, "intent": intent, "refs": refs,
            "book_key": key, "book_keys": [key], "suggestions": suggestions,
        }

    def _four_overview(self, q: str) -> dict:
        if any(w in q for w in ("作者",)):
            lines = ["### 四大名著的作者与成书", ""]
            for k in HOME_BOOK_KEYS:
                b = C.BOOKS[k]
                lines.append(f"- **《{b['name']}》**：{b['dynasty']} · {b['author']} · {b['chapters']}，{b['genre']}。")
            lines += ["", "> 四部经典都经历了长期的民间流传与文人整理、写定，通行署名如上。"]
            return {"answer": "\n".join(lines), "intent": "book_info",
                    "refs": [{"label": "名著导读 · 四大名著作者", "kind": "book"}], "book_keys": HOME_BOOK_KEYS,
                    "suggestions": ["《红楼梦》主要讲了什么？", "《西游记》主要讲了什么？", "四大名著有什么共同点？"]}
        lines = ["### 四大名著速览", "", "“四大名著”通常指《三国演义》《水浒传》《西游记》《红楼梦》四部长篇章回体小说，代表了中国古典小说的最高成就。", ""]
        for k in HOME_BOOK_KEYS:
            b = C.BOOKS[k]
            lines.append(f"- **《{b['name']}》**（{b['dynasty']} · {b['author']}）：{b['desc']}")
        lines += ["", "想从哪一本读起？可以直接点下面的问题，或问我「《红楼梦》主要讲了什么？」。"]
        return {"answer": "\n".join(lines), "intent": "overview",
                "refs": [{"label": "名著导读 · 四大名著总览", "kind": "book"}], "book_keys": HOME_BOOK_KEYS,
                "suggestions": ["《红楼梦》主要讲了什么？", "《西游记》主要讲了什么？", "四大名著的作者分别是谁？"]}

    def _author(self, q: str, books: list[str]):
        for k in HOME_BOOK_KEYS:
            b = C.BOOKS[k]
            if b["author"] in q:
                return {
                    "answer": f"**{b['author']}** 是《{b['name']}》的作者，{b['dynasty']}人。《{b['name']}》是{b['genre']}，全书{b['chapters']}。\n\n{b['summary']}\n\n> 关于作者与成书，学界仍有版本与考证上的讨论；这里采用通行署名。",
                    "intent": "author", "refs": [{"label": f"名著导读 · 《{b['name']}》作者", "kind": "book"}],
                    "book_key": k, "book_keys": [k],
                    "suggestions": [f"《{b['name']}》主要讲了什么？", f"《{b['name']}》的主要人物有哪些？", "四大名著的作者分别是谁？"],
                }
        return None

    # ============================================================
    # 兜底与可选的 DeepSeek 增强
    # ============================================================
    def _fallback(self, q: str, graph: Graph, entities: list[str], books: list[str]) -> dict:
        qf = _squash(q)
        # 四大名著 / 读书类开放问题
        if any(w in q for w in ("四大名著", "古典小说", "章回体", "推荐一本", "读什么")):
            return {
                "answer": (
                    "关于中国古典小说与四大名著，可以从一个最适合你的入口开始：\n\n"
                    "- 喜欢历史风云与谋略交锋，读 **《三国演义》**；\n"
                    "- 喜欢江湖义气与英雄传奇，读 **《水浒传》**；\n"
                    "- 喜欢奇幻想象与成长修行，读 **《西游记》**；\n"
                    "- 喜欢细腻人情与家族兴衰，读 **《红楼梦》**。\n\n"
                    "我目前只围绕四大名著及平台知识图谱作答；你可以点下面的问题，或者用「人物 + 关系」的方式提问。"
                ),
                "intent": "general", "refs": [{"label": "名著导读 · 四大名著总览", "kind": "book"}],
                "book_keys": HOME_BOOK_KEYS, "suggestions": [],
            }
        return {
            "answer": (
                "这个问题很有价值，不过我在本地知识库中暂时没有找到足够准确的依据，不想凭猜测给你一个不严谨的答案。\n\n"
                "可以试着把问题落在具体人物、具体关系或具体作品上，比如：\n"
                "- 「贾宝玉的父亲是谁？」\n"
                "- 「莺儿是谁？」\n"
                "- 「林黛玉和薛宝钗是什么关系？」\n"
                "- 「《西游记》主要讲了什么？」\n\n"
                "你也可以点击下方推荐问题继续探索；若服务端配置了 DeepSeek API，我会把本地检索到的上下文交给大模型进一步润色回答。"
            ),
            "intent": "general", "refs": [{"label": "本地知识库 · 未命中", "kind": "kb"}], "suggestions": [],
        }

    def _llm_config(self):
        key = os.environ.get("DEEPSEEK_API_KEY") or os.environ.get("OPENAI_API_KEY") or ""
        key = key.strip()
        if not key:
            return None
        base = (os.environ.get("DEEPSEEK_BASE_URL") or "https://api.deepseek.com").rstrip("/")
        model = os.environ.get("DEEPSEEK_MODEL") or "deepseek-chat"
        return {"key": key, "url": base + "/chat/completions", "model": model}

    def llm_enabled(self) -> bool:
        return self._llm_config() is not None

    def _llm_daily_limit(self) -> int:
        raw = (os.environ.get("MOYUN_LLM_DAILY_LIMIT") or "").strip()
        if not raw:
            return 0
        try:
            return max(0, int(raw))
        except ValueError:
            return 0

    def _llm_used_today(self, conn) -> int:
        # 与 qa_logs.created_at 使用同一北京时间口径，否则云端 UTC 会在 0–8 点误判额度。
        today = db.today_str()
        row = conn.execute(
            "SELECT COUNT(*) AS c FROM qa_logs WHERE substr(created_at,1,10)=? AND source IN ('deepseek','hybrid')",
            (today,),
        ).fetchone()
        return int(row["c"]) if row else 0

    def _llm_context(self, graph: Graph, q: str, local: dict) -> str:
        parts = ["以下是本地知识库检索到的权威上下文（仅可据此回答；不足时明确说明知识库未收录，不要虚构人物关系）："]
        ents = local.get("entities") or []
        for name in ents[:3]:
            note = self._find_note(name)[1]
            node = graph.node_by_name.get(name)
            if node:
                bk = node["book_key"]
                parts.append(f"\n【《{_book_name(bk)}》· {name}】")
                if note:
                    parts.append(f"人物小传：{note['bio']} 性格：{note['traits']} 结局：{note['fate']}")
                rels = []
                for g, ns in graph.top_groups(name, limit=8):
                    rels.append(f"{g}：{'、'.join(ns[:8])}")
                parts.append("图谱关系：" + "；".join(rels))
                for e in graph.edges:
                    if e["source"] == name or e["target"] == name:
                        parts.append(f"{e['source']} 是 {e['target']} 的{e['relation']}")
        if not ents:
            for k in HOME_BOOK_KEYS:
                b = C.BOOKS[k]
                parts.append(f"\n【《{b['name']}》】{b['dynasty']}·{b['author']}，{b['genre']}，{b['chapters']}。{b['summary']} 主题：{'；'.join(b['themes'])}；经典情节：{'、'.join(b['episodes'])}。")
            for f in C.FAQ_ENTRIES:
                parts.append(f"\n【常见问题 · {f['title']}】{f['answer'][:700]}")
        return "\n".join(parts)[:9000]

    def _try_llm(self, conn, graph: Graph, q: str, local: dict):
        cfg = self._llm_config()
        if not cfg:
            return None
        limit = self._llm_daily_limit()
        if limit and self._llm_used_today(conn) >= limit:
            local["answer"] = (local.get("answer") or "").rstrip() + (
                f"\n\n> 今日 DeepSeek 增强体验额度（{limit} 次）已用完，本次由本地知识库作答。"
            )
            if not self._llm_limit_warned:
                print(f"[qa] DeepSeek 增强已达今日上限 {limit} 次，后续回退本地知识库。")
                self._llm_limit_warned = True
            return None
        context = self._llm_context(graph, q, local)
        payload = {
            "model": cfg["model"],
            "messages": [
                {"role": "system", "content": "你是“墨韵”，一个严谨、有文采的四大名著导读助手。请优先依据给定上下文作答，使用简体中文与 Markdown；若上下文不足，请坦率说明并给出可继续追问的方向，绝不编造人物关系或原著情节。"},
                {"role": "user", "content": f"【本地知识库上下文】\n{context}\n\n【读者问题】\n{q}"},
            ],
            "temperature": 0.5,
            "max_tokens": 900,
            "stream": False,
        }
        req = urllib.request.Request(
            cfg["url"], data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {cfg['key']}"}, method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = (data.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
            if not text:
                return None
            return {
                "answer": text, "intent": "deepseek", "source": "deepseek",
                "entities": local.get("entities", []), "book_key": local.get("book_key"),
                "book_keys": local.get("book_keys", []),
                "refs": [{"label": "DeepSeek 增强生成 · 基于本地知识库上下文", "kind": "ai"}] + (local.get("refs") or []),
                "suggestions": local.get("suggestions", []),
            }
        except Exception as exc:  # 网络异常时静默回退本地答案
            if not self._llm_warned:
                print(f"[qa] DeepSeek 增强暂不可用，已回退本地模式：{exc}")
                self._llm_warned = True
            return None
