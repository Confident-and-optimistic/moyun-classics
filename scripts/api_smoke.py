# -*- coding: utf-8 -*-
"""墨韵平台 API 冒烟与权限回归测试。用法：python scripts/api_smoke.py [base_url]"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
TOKENS = {}
PASSED = 0


def call(method, path, body=None, token=None, expected=200, raw=False):
    url = BASE + path
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            status = resp.status
            payload = resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        status = exc.code
        payload = exc.read().decode("utf-8")
    if raw:
        return status, payload
    try:
        obj = json.loads(payload)
    except Exception:
        obj = {"_text": payload}
    if expected is not None and status != expected:
        raise AssertionError(f"{method} {path}: expected {expected}, got {status}: {str(obj)[:500]}")
    return obj


def ok(label, cond, detail=""):
    global PASSED
    if not cond:
        raise AssertionError(f"{label} 失败 {detail}")
    PASSED += 1
    print(f"  PASS  {label}")


def main():
    print(f"== 墨韵 API 回归：{BASE} ==")
    h = call("GET", "/api/health")
    ok("健康检查", h.get("ok") and h.get("service") == "墨韵")

    # 未登录访问受保护接口
    call("GET", "/api/admin/nodes", expected=401)
    call("GET", "/api/graph", expected=401)
    ok("未登录保护（401）", True)

    # 错误密码
    bad = call("POST", "/api/auth/login", {"username": "admin", "password": "wrong-pass"}, expected=401)
    ok("错误密码拒绝", bad.get("ok") is False and "错误" in bad.get("error", ""))

    # 管理员登录
    admin = call("POST", "/api/auth/login", {"username": "admin", "password": "Admin@123456"})
    TOKENS["admin"] = admin["token"]
    ok("管理员登录", admin["user"]["role"] == "admin" and admin["user"]["username"] == "admin")
    me = call("GET", "/api/auth/me", token=TOKENS["admin"])
    ok("GET /auth/me", me["user"]["nickname"] == "墨韵主人")

    home = call("GET", "/api/home")
    ok("首页四部书", len(home["books"]) == 4 and home["stats"]["nodes"] == 398 and home["stats"]["relations"] == 791)
    ok("原始三元组统计", home["stats"]["triples"] == 794 and home["stats"]["users"] == 41)
    bdetail = call("GET", "/api/books/hongloumeng")
    ok("图书详情", bdetail["book"]["name"] == "红楼梦" and len(bdetail["book"]["top_people"]) == 10)
    call("GET", "/api/books/notabook", expected=400)
    ok("非法书目 400", True)

    # 演示用户权限
    demo = call("POST", "/api/auth/login", {"username": "demo", "password": "Demo@123456"})
    TOKENS["demo"] = demo["token"]
    ok("演示用户登录", demo["user"]["role"] == "user")
    call("GET", "/api/admin/nodes", token=TOKENS["demo"], expected=403)
    ok("普通用户禁止访问后台（403）", True)

    # 大屏
    dash = call("GET", "/api/dashboard/overview", token=TOKENS["admin"])
    ok("大屏统计", dash["stats"]["nodes"] == 398 and len(dash["work_heat"]) == 4 and len(dash["system_heat"]["labels"]) == 7)
    ok("大屏画像数据", len(dash["regions"]) >= 6 and len(dash["jobs"]) >= 5 and any(a["name"] == "未填写" for a in dash["age_groups"]))
    ok("角色热度", len(dash["role_heat"]) >= 8 and dash["role_heat"][0]["name"] == "夏侯惇")

    # 图谱
    g = call("GET", "/api/graph?book=hongloumeng", token=TOKENS["admin"])
    ok("红楼主图", len(g["nodes"]) == 105 and len(g["edges"]) == 187 and g["group_mode"] == "category")
    gf = call("GET", "/api/graph?book=hongloumeng&focus=" + urllib.parse.quote("贾宝玉") + "&depth=1", token=TOKENS["admin"])
    ok("贾宝玉 ego 图", gf["focus"]["name"] == "贾宝玉" and len(gf["nodes"]) > 10 and any(n["is_focus"] for n in gf["nodes"]))
    ga = call("GET", "/api/graph", token=TOKENS["admin"])
    ok("四部合图", len(ga["nodes"]) == 398 and len(ga["edges"]) == 791 and ga["group_mode"] == "book" and len(ga["categories"]) == 4)
    call("GET", "/api/graph?focus=" + urllib.parse.quote("不存在人物XYZ"), token=TOKENS["admin"], expected=404)
    ok("未收录人物 404", True)

    # 词云
    wc = call("GET", "/api/wordcloud", token=TOKENS["admin"])
    ok("四部词云", len(wc["books"]) == 4 and all(len(b["items"]) >= 30 for b in wc["books"]))
    ok("词云字重按关系度", wc["books"][0]["items"][0]["value"] >= wc["books"][0]["items"][-1]["value"])

    # 问答
    qa = call("POST", "/api/qa", {"question": "贾宝玉的父亲是谁？"}, token=TOKENS["demo"])
    ok("关系问答", "贾政" in qa["answer"] and qa["book_key"] == "hongloumeng", qa.get("answer", "")[:80])
    ok("问答返回结构", len(qa["suggestions"]) == 3 and isinstance(qa["entities"], list) and qa["source"] in ("local", "deepseek"))
    qa2 = call("POST", "/api/qa", {"question": "莺儿是谁？"}, token=TOKENS["demo"])
    ok("人物档案问答", "莺儿" in qa2["answer"] and "薛宝钗" in qa2["answer"])
    qa3 = call("POST", "/api/qa", {"question": "比较林黛玉和薛宝钗"}, token=TOKENS["demo"])
    ok("人物比较问答", qa3["intent"] != "general" and len(qa3["answer"]) > 80)
    call("POST", "/api/qa", {"question": "   "}, token=TOKENS["demo"], expected=400)
    ok("空问题 400", True)
    hist = call("GET", "/api/qa/history", token=TOKENS["demo"])
    ok("问答记录", hist["total"] >= 3 and len(hist["items"]) >= 3)
    did = hist["items"][0]["id"]
    call("DELETE", f"/api/qa/history/{did}", token=TOKENS["demo"])
    ok("删除单条问答记录", call("GET", "/api/qa/history", token=TOKENS["demo"])["total"] == hist["total"] - 1)
    call("DELETE", "/api/qa/history", token=TOKENS["demo"])
    ok("清空问答记录", call("GET", "/api/qa/history", token=TOKENS["demo"])["total"] == 0)

    # 问答后热度发生变化：再问几次贾宝玉，确保其进入角色热度 Top14
    for _ in range(5):
        call("POST", "/api/qa", {"question": "贾宝玉有哪些关系？"}, token=TOKENS["demo"])
    dash2 = call("GET", "/api/dashboard/overview", token=TOKENS["admin"])
    wh = {x["key"]: x["value"] for x in dash2["work_heat"]}
    ok("问答累计作品热度", wh["hongloumeng"] >= 38 + 3, wh)
    ok("问答累计角色热度", any(x["name"] == "贾宝玉" for x in dash2["role_heat"]))

    # 后台：选项、实体、关系
    opt = call("GET", "/api/admin/options", token=TOKENS["admin"])
    ok("后台选项", len(opt["books"]) == 4 and "贾家荣国府" in opt["categories"]["hongloumeng"] and len(opt["relation_names"]) >= 20)
    nodes = call("GET", "/api/admin/nodes?book=xiyouji&page=1&page_size=10", token=TOKENS["admin"])
    ok("实体分页", len(nodes["items"]) == 10 and nodes["total"] == 33)
    sun = call("GET", "/api/admin/nodes?search=" + urllib.parse.quote("孙悟空"), token=TOKENS["admin"])["items"][0]
    created = call("POST", "/api/admin/nodes", {"name": "冒烟测试人物", "book_key": "xiyouji", "category": "凡人", "summary": "自动化测试临时实体"}, token=TOKENS["admin"])
    nid = created["id"]
    ok("新增实体", created["ok"] and nid > 0)
    call("POST", "/api/admin/nodes", {"name": "冒烟测试人物", "book_key": "xiyouji", "category": "凡人"}, token=TOKENS["admin"], expected=409)
    ok("重复实体 409", True)
    upd = call("PUT", f"/api/admin/nodes/{nid}", {"name": "冒烟测试人物", "book_key": "xiyouji", "category": "其他", "summary": "已更新"}, token=TOKENS["admin"])
    ok("编辑实体", upd["ok"])
    rc = call("POST", "/api/admin/relations", {"source_id": nid, "target_id": sun["id"], "relation": "测试关系"}, token=TOKENS["admin"])
    rid = rc["id"]
    ok("新增关系", rc["ok"] and rid > 0)
    call("POST", "/api/admin/relations", {"source_id": nid, "target_id": sun["id"], "relation": "测试关系"}, token=TOKENS["admin"], expected=409)
    ok("重复关系 409", True)
    call("POST", "/api/admin/relations", {"source_id": nid, "target_id": nid, "relation": "自环"}, token=TOKENS["admin"], expected=400)
    ok("自环关系拒绝", True)
    rlist = call("GET", "/api/admin/relations?search=" + urllib.parse.quote("冒烟测试人物"), token=TOKENS["admin"])
    ok("关系搜索", rlist["total"] == 1 and rlist["items"][0]["source_name"] == "冒烟测试人物" and rlist["items"][0]["target_name"] == "孙悟空")
    call("PUT", f"/api/admin/relations/{rid}", {"source_id": nid, "target_id": sun["id"], "relation": "测试关系改"}, token=TOKENS["admin"])
    call("DELETE", f"/api/admin/nodes/{nid}", token=TOKENS["admin"], expected=409)
    ok("有关系的实体禁止删除（409）", True)
    call("DELETE", f"/api/admin/relations/{rid}", token=TOKENS["admin"])
    call("DELETE", f"/api/admin/nodes/{nid}", token=TOKENS["admin"])
    ok("清理测试实体/关系", call("GET", "/api/admin/nodes?search=" + urllib.parse.quote("冒烟测试人物"), token=TOKENS["admin"])["total"] == 0)

    # 用户管理
    users = call("GET", "/api/admin/users?search=reader&page=1&page_size=10", token=TOKENS["admin"])
    ok("用户分页与概览", users["total"] == 39 and users["summary"]["total"] >= 41)
    call("PUT", "/api/admin/users/1", {"role": "user", "status": 1}, token=TOKENS["admin"], expected=400)
    ok("不能降级当前管理员", True)
    uid = users["items"][0]["id"]
    before = users["items"][0]["status"]
    call("PUT", f"/api/admin/users/{uid}", {"role": "user", "status": 1 - before}, token=TOKENS["admin"])
    after_row = call("GET", "/api/admin/users?search=reader&page=1&page_size=10", token=TOKENS["admin"])["items"][0]
    ok("停用/启用用户", after_row["status"] == 1 - before)
    call("PUT", f"/api/admin/users/{uid}", {"role": "user", "status": before}, token=TOKENS["admin"])

    # 注册、资料、改密
    import time
    uname = "smoke_" + str(int(time.time()))
    reg = call("POST", "/api/auth/register", {"username": uname, "nickname": "冒烟读者", "password": "Smoke@123", "agreement": True})
    tok = reg["token"]
    other = call("POST", "/api/auth/login", {"username": uname, "password": "Smoke@123"})
    ok("注册并自动登录", reg["user"]["username"] == uname and reg["user"]["role"] == "user")
    call("POST", "/api/auth/register", {"username": uname, "nickname": "重复", "password": "Smoke@123", "agreement": True}, expected=409)
    ok("重复用户名 409", True)
    call("POST", "/api/auth/register", {"username": "x", "nickname": "短", "password": "123456", "agreement": True}, expected=400)
    ok("非法用户名 400", True)
    prof = call("PUT", "/api/auth/profile", {"nickname": "冒烟书友", "age": 25, "gender": "F", "region": "浙江", "job": "学生", "email": "smoke@example.com", "bio": "测试签名"}, token=tok)
    ok("保存个人资料", prof["user"]["nickname"] == "冒烟书友" and prof["user"]["age"] == 25 and prof["user"]["region"] == "浙江")
    call("PUT", "/api/auth/profile", {"age": 999}, token=tok, expected=400)
    ok("资料校验 400", True)
    pw = call("PUT", "/api/auth/password", {"old_password": "Smoke@123", "new_password": "Smoke@456"}, token=tok)
    ok("修改密码", pw["ok"])
    call("POST", "/api/auth/login", {"username": uname, "password": "Smoke@123"}, expected=401)
    call("GET", "/api/auth/me", token=other["token"], expected=401)
    ok("改密后其他设备会话失效（401）", True)
    ok("改密后当前会话保持", call("GET", "/api/auth/me", token=tok)["user"]["username"] == uname)
    relogin = call("POST", "/api/auth/login", {"username": uname, "password": "Smoke@456"})
    ok("新密码可登录", relogin["token"] != tok)
    call("POST", "/api/auth/logout", token=relogin["token"])
    call("GET", "/api/auth/me", token=relogin["token"], expected=401)
    call("POST", "/api/auth/logout", token=tok)
    call("GET", "/api/auth/me", token=tok, expected=401)
    ok("退出登录", True)

    print(f"\n全部通过：{PASSED} 项检查 ✅")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as exc:
        print(f"\n❌ {exc}")
        sys.exit(1)
