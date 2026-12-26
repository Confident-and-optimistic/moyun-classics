# 墨韵 · 架构与验证记录

本文档说明“墨韵”的复现范围、技术架构、数据口径、接口、问答引擎与验证结果。用户向说明见 [README](../README.md)。

## 1. 复现范围与技术取舍

需求来自《四大名著分析平台系统开发说明》（桌面 `计算机设计大赛` 目录）中的功能设计：登录注册、用户管理、个人中心、智能问答、多尺度知识图谱、词云、统计大屏、知识节点 / 关系管理、JSON/CSV 导入导出等；并提供原项目 `可视化源码/` 的 Python(Django) + Vue 源码、SQL 与素材作为真实数据来源。

本机没有 Neo4j、MySQL 服务，只有 Python 标准库与 Node 16；原前端是 Vue 2.6 + Vuetify 2 + ECharts，且页面与文档截图并不一致。为让用户“双击即可运行”，采用以下方案：

| 维度 | 原项目 / 文档 | 墨韵复现 |
| --- | --- | --- |
| 后端 | Django 4 + DRF | **Python 3.8+ 标准库**：`ThreadingHTTPServer` + 自写轻路由 |
| 图数据库 | Neo4j 5 + Cypher | **SQLite 关系表 + Python 内存邻接表**，等价完成双向关系、多跳与路径查询 |
| 业务库 | MySQL 8 | **SQLite 单文件** `data/sdmz.db`（无需服务） |
| 前端 | 文档：Vue 3 + Vuetify 3 + D3；源码：Vue 2 + Vuetify 2 + ECharts | **零构建原生 SPA + ECharts 4.3.2 + echarts-wordcloud**，复用原素材 |
| 问答 | QA 算法只返回人物名；文档要求规则 + LLM 富文本 | 本地图谱推理 + 规则意图识别 + 60 位人物档案 + 12 篇 FAQ；可选 DeepSeek 增强 |
| 启动 | MySQL + Neo4j + Django + Vue dev server | `启动墨韵.bat` 一条命令 / 双击；首启自动建库 |
| 数据 | 原始三元组 794 行、旧 SQL 含真实用户 PII | 完整复用 794 行三元组与历史 QA 聚合；41 位用户**全部重建为虚构人物** |

**保留并升级的功能**：登录注册（含演示账号一键进入）、个人中心（资料 / 头像 / 改密 / 问答手记）、首页与图书详情、富文本智能问答（含引用依据与推荐追问）、四书交互知识图谱（全图 / 单书 / 聚焦 / 1–2 阶 / 搜索 / 图例 / 人物侧栏）、四书词云（三种权重）、数据大屏（四指标 + 系统热度 / 地域 / 职业 / 作品 / 角色 / 读者画像 / 最近提问）、管理员知识节点与关系 CRUD、用户角色与启停管理。

**未照搬 / 未纳入**：旧的短信验证码、Gravatar 等外部依赖、原始不安全的明文密码、原用户隐私字段；事件 / 地点 / 典故未作为独立图节点（以 FAQ 与作品导读呈现）；CSV / JSON 批量导入导出未做成界面按钮（数据导入由脚本 `scripts/*` 与首启种子完成）；没有把本地问答包装成“大模型”，默认是**可核验的本地图谱与知识库引擎**，仅在显式配置 API Key 时启用大模型兜底。

## 2. 总体架构

```text
浏览器 SPA（static/index.html + css/js）
  │  fetch /api/*，Authorization: Bearer <token>
  ▼
sdmz/server.py  ThreadingHTTPServer
  ├─ 静态托管 static/ 与 / 的 SPA 回退（hash 路由）
  ├─ /api/* → sdmz/api.py :: Api.dispatch()
  └─ 访问日志 → run/server.out.log
        │
        ├─ sdmz/api.py      鉴权、校验、业务查询、管理员接口
        ├─ sdmz/qa.py       Graph + QAService（意图路由 / 关系推理 / 可选 DeepSeek）
        ├─ sdmz/content.py  四书元数据、人物档案、FAQ、关系同义与逆关系
        └─ sdmz/db.py       SQLite schema、种子导入、PBKDF2、会话、日志
                                   │
                                   ▼
                            data/sdmz.db
```

运行方式：`python run.py [--port 8000] [--open] [--reset-db]`；`start.ps1` 负责找 Python、找空闲端口并调用 `run.py`。`SDMZ_DB_PATH` 环境变量可覆盖数据库路径（测试隔离用，如 `run/smoke.db`）。

### 2.1 云端部署形态（Render）

- **线上状态（2026-12-26 20:26 北京时间）**：<https://moyun-classics.onrender.com> 已 Live（应用代码提交 `ade30e7`，包含云端适配 `0aeb375`、时区修复 `559e6df`、公网登录页凭据修复 `a2b6eff` 与静态资源缓存修复 `ade30e7`；最新提交见 `main` HEAD）；Render 服务 `moyun-classics`（`srv-dcnqpt4ipgvc73ddsqeg`），Blueprint `exs-dcnqpnkipgvc73ddsdp0`，Singapore / Free。公网 API 验收 **25 / 25**、公网真实浏览器验收 **12 / 12**；详见 [`DEPLOYMENT.md`](DEPLOYMENT.md) 与 `run/deploy.out.txt`、`run/cloud_browser.out.txt`。
- 仓库：`https://github.com/Confident-and-optimistic/moyun-classics`；Blueprint：`render.yaml`（`runtime: python`、`plan: free`、`region: singapore`、`buildCommand: pip install -r requirements.txt`、`startCommand: python run.py`、`healthCheckPath: /api/health`）。
- 运行时适配：`server.main()` 的 `--host` / `--port` 默认值读取 `MOYUN_HOST`/`HOST`、`MOYUN_PORT`/`PORT`（CLI 参数仍可覆盖），托管平台注入 `PORT` 后即监听 `0.0.0.0:$PORT`；本地无这些变量时仍是 `127.0.0.1:8000`。
- 云端初始化：`db._seed_users` 在首次建库时用 `MOYUN_ADMIN_PASSWORD` / `MOYUN_DEMO_PASSWORD` 覆盖初始密码（8–72 位；不设置则仍为本地默认 `Admin@123456` / `Demo@123456`）。数据库只保存 PBKDF2 哈希；已有数据库不会因修改环境变量而改密。
- **公网登录页凭据边界**：`pages`/`core.js` 的 `renderAuth` 用 `localDemo` 判定访问环境（`file:` 或 `localhost` / `127.0.0.1` / `::1` / `[::1]`）。本机显示“管理员 · admin”与“读者 · demo”两个一键入口和本地演示提示；**公网仅渲染“读者 · demo”一键入口**，不展示云端管理员账号、默认密码或“数据存储于本机”之类的错误文案，管理员必须用云端随机密码表单登录。`cloud_browser_check.js` 对公网登录页增加了“无管理员一键按钮、说明中无 `Admin@123456`”断言。
- **静态资源缓存策略**：`server._serve_static` 对 `index.html`、应用 `.js` / `.css` 返回 `Cache-Control: no-cache`，同时 `static/index.html` 给本应用脚本 / 样式加 `?v=20261226` 版本参数；避免重新部署后浏览器仍用旧的 `core.js`（走查时公共登录页旧版曾因 1 小时缓存而继续显示管理员入口）。ECharts 资源保留 1 天缓存、图片保留 1 小时缓存。
- **云端时区修复**：Render 容器系统时区为 UTC。`db.now_dt()` 固定使用 `datetime.now(timezone(timedelta(hours=8))).replace(tzinfo=None)`（`CN_TZ = UTC+8`，保持与本地 SQLite 一致的 naive 时间字符串）；`api._dashboard` 的“今天”用 `db.now_dt().date()`，`qa._llm_used_today()` 用 `db.today_str()`（与 `qa_logs` 的北京时间口径一致，避免 UTC 0–8 点误判每日额度）。修复后公网 `/api/health` 与北京时间偏差 1–2 秒，大屏“最近提问”显示“刚刚”。详见 `DEPLOYMENT.md` §3。
- 启动日志不再输出任何密码；云端若检测到 `RENDER` 且未设置 `MOYUN_ADMIN_PASSWORD`，会打印警告（仍建议必须配置）。启动横幅只显示 DeepSeek 是否启用及每日上限。
- 公网成本保护：`MOYUN_LLM_DAILY_LIMIT` 读取 `qa_logs` 中当天 `source='deepseek'` 的成功次数；达到上限后 `_try_llm` 直接返回 `None`，并把“今日额度已用完，本次由本地知识库作答”的提示追加在本地兜底答案后。并发下可能略微超过上限（非原子计数），对课程演示足够。
- 数据持久性：Render Free 无 Persistent Disk；休眠 / 重启 / 重新部署后实例文件系统重建，SQLite 回到首次 seed 状态；免费实例 15 分钟无流量会休眠，冷启动约数十秒。长期数据需升级带持久磁盘的实例或更换托管。
- 仓库去敏：`.gitignore` 排除 `run/`、`data/*.db*`、`.env*`、`*.key`、`__pycache__/` 与未前端引用的 `static/assets/video/`；Key 仅存于本机用户环境变量与 Render Secret，不进入 Git。

## 3. 数据模型（`data/sdmz.db`）

SQLite 开启 `PRAGMA foreign_keys = ON`，主要表：

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `meta` | key, value | `seed_version`、种子时间等 |
| `users` | id, username(UNIQUE NOCASE), password_hash, nickname, realname, role, status, gender, age, region, job, email, phone, bio, avatar, created_at, updated_at, last_login_at | 角色 `admin/user`；`status=1` 启用；头像可为站内路径或 ≤800KB 的 data URL |
| `nodes` | id, name, book_key, category, summary, created_at, updated_at；`UNIQUE(book_key,name)` | 398 个图谱人物；`summary` 默认空，展示时用 `content.CHARACTER_NOTES` 档案补充 |
| `relations` | id, source_id→nodes(id) ON DELETE RESTRICT, target_id→nodes(id) ON DELETE RESTRICT, relation, created_at, updated_at；`UNIQUE(source_id,target_id,relation)` | 791 条关系；**语义：source 是 target 的 relation** |
| `auth_sessions` | token(PK), user_id→users(id) CASCADE, created_at, expires_at | 登录会话；7 天过期；改密时删除其他会话 |
| `login_logs` | id, user_id, username, ip, user_agent, success, created_at | 登录成功 / 失败日志；驱动系统热度与最近登录 |
| `qa_logs` | id, user_id, question, answer, intent, source, book_key, entities(JSON), refs(JSON), suggestions(JSON), created_at | 每个用户的问答手记；清空 / 删除只影响自己的记录，不回滚 `qa_demand` 与作品热度 |
| `qa_demand` | book_key, name, count；`UNIQUE(book_key,name)` | 人物提问需求；种子来自旧 `tb_qa_log` 聚合，新提问递增 |
| `work_heat` | book_key(PK), count | 作品热度累计；种子 61 / 38 / 10 / 9；新提问递增，与 `qa_logs` 无强一致事务要求（展示统计） |

索引：`nodes(book_key)`、`relations(source_id)`、`relations(target_id)`、`auth_sessions(user_id)`、`qa_logs(user_id,id)`、`login_logs(created_at)`。

### 3.1 图谱语义与逆关系

每行原始三元组为 `A,B,relation,catA,catB`，含义为 **“A 是 B 的 relation”**，而不是“A 的 relation 是 B”：

- `贾宝玉,贾政,儿子` → 贾宝玉是贾政的儿子；
- `贾宝玉,薛宝钗,丈夫` → 贾宝玉是薛宝钗的丈夫；
- `孙悟空,唐僧,徒弟` → 孙悟空是唐僧的徒弟。

`Graph` 载入时：
1. 正反两向建立索引：查询 `X 的 R` 时取 `adj[X][规范化关系组][other]`。原始数据包含大量对称 / 逆关系记录（如“父亲 / 儿子”各有记录）。`content.RELATION_QUERY_GROUPS` 把 238 个口语关系词归并为 95 个规范组。
2. 对没有显式反向记录的组（如“孩子”“父母”），用 `INVERSE_GROUPS` 与反推表补充反向查询；优先使用明确逆映射，避免“哥哥→弟弟”这类错误扩大。
3. **长幼回退**：查询 `X 的哥哥` 若图中没有“哥哥”，回退到“兄弟”组，并在回答中注明“图谱没有标注长幼次序”，不把兄弟关系说成哥哥；姐姐 / 妹妹同理。
4. **路径**：`X 和 Y 是什么关系` 先查直接边；无直接边则做无向 BFS 最短路径（≤ 4 步），输出每一步的原始关系（例如 林黛玉 → 贾宝玉 → 薛宝钗）。
5. **邻居汇总**：`X 有哪些关系 / 认识谁` 按规范化关系组分组；折叠“父母 ⊃ 父亲+母亲”“妻子 ⊃ 妻+妾”等冗余；保留原始边数与“N 人 / M 条”两种口径。
6. **排行与中心性**：`谁的关系最多` 按去重后的直接关系边数量排行（并说明正反记录口径）；角色 / 作品热度来自 `qa_demand` 与 `work_heat`。

### 3.2 种子数据与统计口径

- `data/triples/*.txt`：从原项目 `import/triples1..4.txt` 复制；共 794 行、有效 794 行。导入时按 `(source,target,relation)` 去重掉 3 条重复（红楼 1、水浒 2），得到 791 条关系；按 `name` 得到 398 个人物，跨书无同名。
- 分书（节点 / 关系）：红楼 105 / 187；三国 122 / 146；水浒 138 / 302；西游 33 / 156。
- 人物类别：红楼（贾家荣国府、贾家宁国府、薛家、王家、史家、林家、其他）；三国（魏、蜀、吴、群雄）；水浒（天罡、地煞、朝廷、其他、祝家庄、大名府、曾头市）；西游（取经团队、神仙、妖精、凡人）。
- `data/seed_metrics.json`：由 `scripts/extract_legacy_metrics.py` 读取旧 `sdmz.sql` 的 `tb_qa_log`（118 条）聚合生成：作品热度 三国 61 / 红楼 38 / 西游 10 / 水浒 9；以及各人物历史需求（如 夏侯惇 12、诸葛亮 10、薛宝琴 7、邢岫烟 5 等）。仅使用聚合结果，不保留旧用户行。
- 41 位演示用户：`admin`、`demo`、`reader01`–`reader39`（虚构姓名 / 昵称 / 邮箱 `.example` / 手机号）；`reader39` 停用。性别 男 28 / 女 12 / 未填 1；年龄组 10–20 岁 17 / 21–30 岁 15 / 31–40 岁 6 / 40+ 岁 2 / 未填 1；职业 学生 26、公务员 5、医生 3、IT 工程师 3、艺术家 2、教师 1、其他 1；地域 浙江 11 / 河北 6 / 黑龙江 5 / 江苏 4 / 上海 3 / 北京 2 / 四川 2 / 安徽 2 / 福建、湖南、广东、天津各 1。这些分布与原说明截图对齐。
- 种子登录日志：过去 14 天按 `[4,6,5,8,11,9,7,12,15,10,8,12,9,4]` 次生成 122 条成功日志，另有 admin/demo 的补录，用于大屏曲线。真实登录 / 问答会继续累加。
- 大屏口径：`system_heat` 为近 7 日 `登录成功次数 + 提问次数 × 2` 的加权热度；`work_heat` 为种子历史 + 平台新提问累计；`role_heat` 为 `qa_demand` 按人物名聚合（top 14）；`regions` 取前 8；`age_groups` 为 10–20 / 21–30 / 31–40 / 40+ / 未填写；`updated_at` 为请求时本机时间。
- 与文档截图不同之处：原截图数字为 三元组 794 / 实体 398 / 关系 791 / 用户 41（一致），但作品热度截图为 63 / 53 / 19 / 9，旧 SQL 实际聚合为 61 / 38 / 10 / 9。本平台采用**真实聚合值**，不硬编码截图数字。

## 4. 问答引擎（`sdmz/qa.py`）

### 4.1 路由顺序（`QAService.answer`）

1. 身份 / 帮助 / 问候；
2. FAQ 命中（标题、关键词 `needs` / `needs_any`）；
3. 解析问题：别名（宝玉、黛玉、孔明、齐天大圣等）、书目、比较标记、人物对、关系词；
4. 比较类问题（人物 / 书目 / 四书总览）；
5. 人物对关系（直接边 → 无向最短路 ≤4 步，输出路径证据）；
6. 关系直查 / 逆查 / 链式多跳 / 并列分支；
7. 单实体邻居汇总；
8. 人物档案（全览 / 性格 / 结局 / 经历 / 本领 / 图谱未收录小传）；
9. 排行与“最…”问题；
10. 书目 / 作者 / 四书总览；
11. 本地兜底导览；若配置了 DeepSeek，则做 LLM 增强；否则返回诚实引导与推荐追问。

固定返回结构：`{ok,id,question,answer,intent,source,entities,book_key,refs,suggestions,created_at}`。`answer` 为 Markdown；`refs` 为 `{label, kind}`（`graph` / `note` / `book` / `ai`）；`suggestions` 为 3 条追问。意图枚举：`identity, greeting, help, faq, relation, relation_path, neighbor, ranking, character, compare, book_info, book, overview, author, deepseek, general` 等（前端 `MY.ui.intentLabel` 有兜底）。

### 4.2 本地知识库（`sdmz/content.py`）

- `BOOKS`：四书作者、朝代、回数、体裁、主题、经典情节、阅读建议、引诗 / 引词、主色与软色。
- `CHARACTER_NOTES`：60 位重点人物（红楼 15、三国 14、水浒 15、西游 16）的别号、身份简介、性格、关键经历、结局。图谱侧栏与问答档案共用；其余人物从图谱关系生成基础描述。
- `FAQ_ENTRIES`：12 篇，覆盖大闹天宫、三打白骨精、草船借箭、桃园结义、武松打虎、倒拔垂杨柳、黛玉葬花、宝玉挨打、黛玉进贾府、西门庆与贾宝玉比较、传统文化、四大名著作者等。
- `CHARACTER_ALIASES`、`RELATION_QUERY_GROUPS`、`REL_ALIASES`、`INVERSE_GROUPS`、`RELATION_TERMS`（按长度降序匹配）等语义资源；`scripts/analyze_categories.py` 可用于校验类别 / 逆关系覆盖。

### 4.3 可选 DeepSeek 增强

- 环境变量：`DEEPSEEK_API_KEY`（或兼容 `OPENAI_API_KEY`）、`DEEPSEEK_BASE_URL`（默认 `https://api.deepseek.com`）、`DEEPSEEK_MODEL`（默认 `deepseek-chat`）。
- Key 存放：只从进程环境变量读取；Windows 下可保存为用户级 `DEEPSEEK_API_KEY`，`scripts/start.ps1` 会在启动时自动载入。项目文件、数据库、前端与日志均不保存 Key。
- 仅在本地路由落到兜底时调用 `{base}/chat/completions`（标准库 `urllib`，无 SDK 依赖），并把本地检索到的图谱 / 档案上下文拼入提示词。
- 返回 `source=deepseek`、`intent=deepseek`，`refs` 标注“DeepSeek 增强生成 · 基于本地知识库上下文”；若调用失败记录一次警告并回退本地导览，不向用户抛异常。
- 每日上限：可选 `MOYUN_LLM_DAILY_LIMIT`（如云端设 50; `0` 或留空为不限）。`QAService._llm_used_today(conn)` 统计当日 `qa_logs.source IN ('deepseek','hybrid')`；达到上限后不发起 HTTP，在本地兜底答案追加额度提示并打印一次 `[qa]` 警告。`_pack` / `qa_logs` 仍按 `source=local` 记录本次为本地兜底。

## 5. HTTP 接口

所有 JSON 响应在成功时为 `{ok:true, ...}`，失败为 `{ok:false, error}` 并使用对应 HTTP 状态码；`Authorization: Bearer <token>`。日期时间用本机时间字符串 `YYYY-MM-DD HH:MM:SS`。

### 公共接口（无需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 `{ok,service,time}`（启动器据此复用已运行实例） |
| GET | `/api/home` | 站点信息、四书卡片、真实统计、推荐问题 |
| GET | `/api/books/{key}` | 图书详情（含热门人物、关系类型分布） |
| GET | `/api/meta/options` | 地区 / 职业选项（个人资料用） |
| POST | `/api/auth/login` | `{username,password}` → `{token,user,expires_in}`；写登录日志 |
| POST | `/api/auth/register` | `{nickname,username,password,agreement:true}` → 自动登录；用户名校验 3–20 位字母数字下划线，昵称 1–20，密码 6–32 |

### 登录用户

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/auth/me` | 当前用户 |
| POST | `/api/auth/logout` | 删除当前会话 |
| PUT | `/api/auth/profile` | 更新昵称 / 姓名 / 邮箱 / 手机 / 年龄 / 性别 / 地区 / 职业 / 签名 / 头像；字段白名单与正则校验；头像 data URL ≤ 1.4MB 文本、解码后 ≤ 800KB |
| PUT | `/api/auth/password` | `{old_password,new_password}`；校验当前密码与强度 / 新旧不同；保留当前 token，删除同一用户的其他会话 |
| POST | `/api/qa` | `{question}`（≤500 字）→ 问答；写 `qa_logs`，递增 `qa_demand` / `work_heat` |
| GET | `/api/qa/history?limit=100` | 当前用户问答手记（limit 1–200，默认 100） |
| DELETE | `/api/qa/history` | 清空当前用户全部问答记录 |
| DELETE | `/api/qa/history/{id}` | 删除当前用户单条记录（不存在也幂等返回 ok） |
| GET | `/api/graph?book=&focus=&depth=1` | 见下 |
| GET | `/api/wordcloud` | 每书 `items`（最多 100）与 `top`；`value = 5 + degree×2 + demand×2` |
| GET | `/api/dashboard/overview` | 大屏全部数据（需登录，未限制管理员） |

`/api/graph` 参数：`book` 可为空或四书 key；`focus` 为人物姓名（可跨书，未传 `book` 时自动定位其作品）；`depth` 1 或 2。返回 `nodes`（`id,name,book_key,category,summary,group,sub_category,book_name,value,is_focus,epithet,traits,events,fate`）、`edges`（`id,source,target,relation,source_name,target_name`，source/target 是节点 id，语义为 source 是 target 的 relation）、`categories`、`focus`、`book/book_name`、`mode`（`category` 单书或 `book` 全图）、`total`、`truncated`。聚焦模式 BFS 上限 90 人；`summary` 默认用 `CHARACTER_NOTES` 的 `bio` 回填；`categories` 排序按数量降序。

### 管理员（`/api/admin/*`，均需 role=admin）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/options` | 四书、各书类别、可用关系名（40 个）、地区 / 职业 |
| GET | `/api/admin/nodes?book=&search=&page=&page_size=` | 节点分页（含 degree、book_name） |
| POST / PUT | `/api/admin/nodes` / `/api/admin/nodes/{id}` | 新增 / 编辑；name ≤20、category ≤20、summary ≤500；编辑时若节点已有关系不允许改 `book_key` |
| DELETE | `/api/admin/nodes/{id}` | 仍有关系时返回 409「该人物仍有 N 条关系记录，请先删除关系后再删除实体」 |
| GET | `/api/admin/relations?book=&search=&page=&page_size=` | 关系分页（含两端名称、作品） |
| POST / PUT | `/api/admin/relations` / `/api/admin/relations/{id}` | 校验：两端存在、同一作品、不可自环、不可重复；关系名非空 ≤20 |
| DELETE | `/api/admin/relations/{id}` | 删除关系 |
| GET | `/api/admin/users?search=&page=&page_size=` | 用户列表 + summary（total/admins/active/disabled） |
| PUT | `/api/admin/users/{id}` | `{role,status}`；不能停用 / 降级当前管理员；至少保留一名启用管理员；停用会删除该用户会话 |

`/api/home`、`/api/books/{key}` 等会按当前数据实时计数；管理员新增节点 / 关系后，图谱、首页统计、大屏与问答立即使用新数据（问答引擎每请求重新构建 `Graph`）。

## 6. 前端（`static/`）

- **零构建 SPA**：`static/index.html` 加载 `vendor/echarts.min.js`（实际版本 4.3.2）、`vendor/echarts-wordcloud.min.js`、`core.js`、`app.js`、`pages-account.js`、`pages-home.js`、`pages-qa.js`、`pages-graph.js`、`pages-wordcloud.js`、`pages-dashboard.js`。
- **路由**：hash 路由 `#/login`、`#/register`、`#/home`、`#/qa`（可带 `?q=问题` 自动提问）、`#/graph`（`?book=&focus=&depth=`）、`#/wordcloud`、`#/dashboard`、`#/profile`（`?tab=profile|history|security`）、`#/admin`（`?tab=nodes|relations|users`）。`core.js` 负责登录态、路由守卫、顶栏 / 移动抽屉、toast、modal、Markdown 渲染与登录注册页；未登录访问业务页会跳登录；非管理员访问后台会被拦回首页。
- **`app.js`**：全局 `MY.onCleanup(fn)` 生命周期（离页时逆序清理 ECharts、定时器、resize 监听、打开的 modal）；`MY.ui.*` 提供意图标签、来源标签、统一 tooltip 样式、配色与 `rgba()` 等。
- **页面模块**：
  - `pages-home.js`：4 张 hero 自动轮播（6.5s，hover 暂停，可点圆点），推荐问题条，四书卡片，图书详情弹窗；`MY.onCleanup` 清轮播定时器。
  - `pages-qa.js`：空态示例卡、消息气泡、Markdown 回答、意图 / 来源 / 书目徽章、依据 chips、复制、去图谱、追问；Enter 发送、Shift+Enter 换行、IME 保护；`#/qa?q=` 自动提问后清掉 URL query；右侧栏建议问题 / 最近问答 / 清空；长回答用 `scrollAnswerTop` 停到回答开头，短回答自然回到底部；对话状态按路由实例隔离，离页 `alive=false` 防异步写入。
  - `pages-graph.js`：ECharts `graph` 力导向；全图按书名着色、单书 / 聚焦按人物类别着色；节点大小按全局关系度；标签默认只显示核心人物（悬停始终显示），可开关；聚焦支持一阶 / 二阶；图例可逐类开关（只重算可见节点与边）；跨书搜索懒加载全量节点；点击节点 / 侧栏关系名打开人物档案侧栏（小传、别号、性格、结局、关键情节、按入边 / 出边分组的关系、相关人物跳转、“以 TA 为中心”“问问墨韵”）；窄屏（<700px）使用更紧凑的力参数；`history.replaceState` 同步 URL；防竞态 `requestSeq`。
  - `pages-wordcloud.js`：2×2 卡片，`echarts-wordcloud`（旧式 `textStyle.normal.*` API）；综合 / 关系度 / 提问热度三种权重；词或 chip 点击进入 `#/graph?book=KEY&focus=NAME` 或人物小卡；不依赖网络字体。
  - `pages-dashboard.js`：4 张渐变指标卡 + 6 张 ECharts 图（系统热度折线、地域横条、职业环图、作品热度柱、性别环图、角色热度横条）+ 年龄分布条 + 最近提问列表。图表点击：作品柱 → 对应书图谱；角色柱 → 聚焦人物；最近提问 → `#/qa?q=`。右上“刷新”重载数据；离页 `dispose` 全部图表。
  - `pages-account.js`：个人中心三 tab（基本资料 / 问答记录 / 修改密码）；头像选择后用 canvas 居中裁成 256×256 JPEG data URL，保存才提交；历史可展开、复制、继续追问、删除、清空；后台节点 / 关系 / 用户三 tab，带搜索、作品筛选、分页、弹窗表单与错误提示；用户角色切换与启停带确认和回滚。
- **视觉**：宣纸底 `#f5f0e6` 系、墨色文字、朱砂主色 `#9b2f28`、青绿与鎏金点缀；四书色 红楼 `#a33a31` / 三国 `#385086` / 水浒 `#2f6e49` / 西游 `#b8772e`；标题楷体、正文宋体 / 系统无衬线回退；首屏古画 + 书封 + 印章 + 竖排题签；响应式断点 1220 / 1080 / 860 / 700。全部图标为内联 SVG，无外部字体 / CDN 请求。
- **离线可控**：`fetch` 仅对本机 `/api` 与 `/static`；不加载第三方脚本。`prefers-reduced-motion` 时关闭部分动画（ECharts `animation:false`）。

## 7. 验证记录

### 7.1 自动化回归

| 脚本 | 结果 | 覆盖重点 | 日志 |
| --- | --- | --- | --- |
| `scripts/api_smoke.py` | **54 / 54 通过**（时区修复后重跑） | 健康检查；未登录 401；错误密码；管理员 / 普通用户登录；角色 403；首页 / 图书 / 大屏 / 图谱 / 词云 / 问答 / 历史；管理员节点与关系 CRUD 校验；用户角色 / 启停保护；注册；资料与头像校验；改密吊销其他会话、保留当前会话；退出登录 | `run/api_smoke.out.txt` |
| `scripts/browser_interactions.js` | **58 / 58 通过**（console / pageerror / requestfailed 0） | 登录；首页轮播、书卡弹窗、推荐问题；问答自动作答、追问、侧栏历史；图谱全图 / 图例、单书、搜索聚焦、二阶、点击节点侧栏、点关系人物、以 TA 为中心、重置；词云三权重 / 点词 / chip / 探索；大屏；后台检索 / 编辑禁用 / 新增→删除节点 / 关系新增预览 / 关系检索编辑 / 用户角色取消回滚；个人中心历史展开 / 改密校验 / 资料 11 字段保存 | `run/interactions.out.txt` |
| `scripts/browser_misc.js` | **24 / 24 通过** | 注册协议拦截与自动登录；普通用户无后台入口、访问被拒；退出登录清 token；demo 演示登录；管理员表单登录；390×844 移动端 10 个页面无横向溢出、汉堡导航、移动端问答 / 图谱 / 词云 / 大屏 / 后台表格内滚动 / 个人中心 | `run/misc.out.txt` |
| `scripts/capture_screenshots.js` | 26 张截图生成；问题 0 | 桌面 1440×1000 全流程 + 手机 390×844；截图前等待动画与清除 toast | `run/capture.out.txt` |
| Python 3.8 启动验证 | 通过 | `Python38\python.exe` 独立 DB / 8022 端口：`/api/health` 正常、`/api/home` 返回 `books=4 nodes=398 relations=791` | 手工记录（临时库已清） |
| 启动器 | 通过 | `start.ps1 -Port 8021 -NoBrowser` 正常起服务；`启动墨韵.bat` 在 8000 已运行时复用并退出 0；空闲端口自动选择逻辑 | 手工记录 |
| DeepSeek 增强 | 通过 | 本机用户级 `DEEPSEEK_API_KEY` 已配置；开放问题“为什么经典作品总能跨越时代打动读者？”经 HTTP 与真实浏览器返回 `source=deepseek`、`intent=deepseek`；`start.ps1` 自动载入用户级 Key 在隔离端口 8021 实测通过（Key 不写入项目） | `run/deepseek_live.out.txt`、`run/deepseek_ui.out.txt`、`run/deepseek_ui.png` |
| `scripts/cloud_smoke.py` | **17 / 17 通过**（时区修复后重跑） | 进程内：`MOYUN_ADMIN_PASSWORD` / `MOYUN_DEMO_PASSWORD` 覆盖初始密码、默认密码失效、`MOYUN_LLM_DAILY_LIMIT=1` 达上限后回退本地并追加提示；子进程：`HOST`/`PORT` 注入、`/api/health`、管理员 / 演示登录、首页与本地问答、启动日志不泄露密码与 Key、云端新库自动 seed | `run/cloud_smoke.out.txt` |
| `scripts/deploy_verify.py`（公网） | **25 / 25 通过** | 目标 `https://moyun-classics.onrender.com`：健康检查与北京时间（偏差 1–2 秒）、首页与静态资源、794 / 398 / 791 / 41、默认管理员密码 401、云端管理员 / demo 登录、权限 403 / 401、本地问答含贾政、DeepSeek 增强（`source=deepseek`，长答约 1200 字、约 6 秒）、图谱 25 / 56 与 398 / 791、词云四图 100 / 100 / 100 / 33、数据大屏、历史（耗时与字数随模型波动，以 `run/deploy.out.txt` 为准） | `run/deploy.out.txt` |
| `scripts/cloud_browser_check.js`（公网） | **12 / 12 通过**，异常 0 | Chrome headless 经代理访问公网：公网登录页仅读者 demo 一键入口、无管理员默认凭据；云端管理员表单登录、DeepSeek 回答渲染、全库图谱 398 / 791、词云 4 canvas、大屏 4 指标 + 5 canvas、手机 390 宽登录 / 首页 / 问答 / 大屏无横向溢出、手机问答含贾政 | `run/cloud_browser.out.txt`、`docs/screenshots/cloud/` |
| 公网登录页凭据修复（`a2b6eff`） | 通过 | 修复前公网登录页展示“管理员 · admin”一键入口与 `Admin@123456` 文案（实际云端默认密码已失效，点击会 401）；修复后公网只展示读者 demo 入口，`cloud_browser_check.js` 断言通过，10 张公网截图已刷新 | `run/redeploy_fix_poll.out.txt`、`run/cloud_browser.out.txt`、`docs/screenshots/cloud/01-login.png`、`07-mobile-login.png` |
| 静态资源缓存修复（`ade30e7`） | 通过 | JS/CSS 改为 `Cache-Control: no-cache`，入口引用 `?v=20261226`；隔离本地服务实测入口 / JS 为 no-cache、图片为 1 小时缓存；公网重部署后轮询确认 `index_cc=no-cache`、`js_cc=no-cache`，并在用户浏览器刷新看到新登录页（无管理员一键入口） | `run/redeploy_final_poll.out.txt`、`sdmz/server.py`、`static/index.html` |
| 云端时区（Render） | 通过 | 修复前 UTC 导致大屏显示 12:06 / “8 小时前”；修复后 health 偏差 1–2 秒、大屏显示北京时间、最近提问“刚刚” | `run/redeploy_poll.out.txt`、`docs/screenshots/cloud/06-dashboard.png` |

测试注意事项：
- 浏览器回归会真实修改 / 注册测试数据并写入问答日志。请先备份或使用干净的 `data/sdmz.db`，测完可 `python -m sdmz.db --reset` 恢复种子。
- `api_smoke.py` 推荐使用隔离 DB：`SDMZ_DB_PATH=run/smoke.db python run.py --port 8011`，再 `python scripts/api_smoke.py http://127.0.0.1:8011`。
- 浏览器脚本固定了本机 Chrome 与 `playwright-core` 路径（`scripts/*.js` 顶部 `CHROME` / `require` 行）；换机器运行需按实际路径调整，且需要 Node 16+（本机使用 bundled Node 运行）。
- `capture_screenshots.js` 会重建 `docs/screenshots/`，建议在 `--reset` 后运行；其截图时点击了“演示账号 · 管理员”并提问“介绍一下林黛玉”，之后如需纯净数据库请再次 reset。
- `cloud_smoke.py` 使用 `run/cloud_smoke*.db` 与端口 8029，完全不触碰 `data/sdmz.db` 与正在运行的本机服务；测试结束自动清理临时库。

### 7.2 功能 / 可用性走查

- 桌面 1440×1000：登录、首页、图书详情、问答空态 / 回答、图谱全图 / 聚焦 / 侧栏 / 二阶、词云、大屏、后台三 tab、个人中心资料 / 手记，均已逐张查看最终截图；无横向溢出、无遮挡关键操作的情况。
- 移动 390×844：首屏、抽屉导航、问答（空态 / 回答）、聚焦图谱、词云、大屏、后台、个人中心逐张查看；修复了问答头部换行、后台 tab 折行、图谱节点出屏、词云副标题孤字换行等问题后重拍。
- 公网线上：桌面登录、DeepSeek 回答、全图、词云、大屏与手机登录 / 首页 / 问答 / 大屏共 10 张截图已查看；时区修复后大屏时间与“刚刚”正确，DeepSeek 徽标与正文渲染正常。**走查中发现的公网登录页默认管理员入口 / 错误文案问题已修复（`a2b6eff`）**：修复后公网登录页只显示读者 demo 一键入口与云端提示，桌面与手机登录截图均已刷新；又因旧 `core.js` 被 1 小时缓存导致用户浏览器刷新仍是旧版，补充缓存修复（`ade30e7`）并在实际浏览器刷新确认新登录页生效。公网截图在 `docs/screenshots/cloud/`。
- 视觉回归中特别处理了 `.page` 进入动画（0.38s）与 modal 动画（0.28s）造成的截图泛白、toast 残留：最终脚本在截图前清除 toast / 等待动画结束。

## 8. 已知边界与后续可做

1. **问答不是通用大模型**：默认为本地确定性图谱 / 规则 / 档案；对没收录的开放文学评论类问题会给引导或走可选 LLM。要获得真正生成式回答，需配置 `DEEPSEEK_API_KEY` 并联网（本机演示环境已在当前用户的环境变量中配置并实测；换一台机器需重新配置）。
2. **人物档案覆盖 60 位重点人物**；其余 338 人以图谱关系为主，卡片小传为自动生成的占位描述。事件 / 地点 / 典故未做成独立实体与关系，只在 FAQ / 作品导读里呈现。
3. **无 CSV/JSON 导入导出界面**：目前图谱种子由 `scripts` 导入，后台提供单条节点 / 关系 CRUD。若需批量维护，可在 `api.py` 增加批量导入接口。
4. **演示级安全**：本地默认 HTTP 回环；公网经 Render HTTPS 反代，云端管理员初始密码用 Secret 注入，DeepSeek 设有全站每日上限；但会话 token 仍存在数据库与 `localStorage`，没有登录限流 / 验证码 / 二级验证 / 找回密码 / CSP / HttpOnly Cookie，也未开启自动备份。公网体验请勿填写敏感个人信息。
5. **数据一致性**：`work_heat`、`qa_demand` 在问答时单次提交递增，与 `qa_logs` 删除 / 清空不做回滚；这是为了让“热度”更像累计指标，但也意味着清空历史不会把大屏数字清零。重置演示数据可恢复种子。
6. **浏览器兼容**：面向现代 Chrome / Edge（ES2017+、CSS grid、Canvas、CSS custom properties）；未在现代 Firefox / Safari 上做专项测试；IE 不支持。
7. **并发规模**：`ThreadingHTTPServer` + SQLite，适合班级 / 课程演示的小规模并发（几十人以内）；高并发或大数据集应换 WSGI/ASGI + 连接池，图算法换专业图库。
8. **原项目 PII 未迁移**，所以 41 位用户中的 `reader01–39` 不能登录；它们只承担统计口径与“用户管理”演示数据。需要更多可登录用户请自行注册（注册后会计入统计）。
9. **Render 免费实例的数据持久性有限**：15 分钟无流量会休眠（冷启动约 30–60 秒），实例磁盘为临时磁盘；休眠重建 / 重新部署后 SQLite 回到种子数据（图谱与演示账号保留，注册用户 / 问答手记 / 后台修改丢失）。需要持久化请升级 Persistent Disk 或迁移到带持久存储的托管；公网行为、回滚与轮换见 [`DEPLOYMENT.md`](DEPLOYMENT.md) §6。

## 9. 复现与后续维护入口

- 数据准备：`scripts/prepare_assets.py`（压缩原素材）、`scripts/extract_legacy_metrics.py`（旧 SQL 聚合）、`scripts/summarize_graph.py` / `analyze_categories.py`（图谱统计与类别 / 逆关系覆盖校验）。
- 问答检查：`python scripts/qa_smoke.py`；调试图谱邻接：`scripts/inspect_graph.py` / `inspect_edges.py`；统计：`inspect_stats.py`。
- 启动器：`scripts/start.ps1`（纯 ASCII，兼容 Windows PowerShell 5.1）；`启动墨韵.bat` 只做代码页设置与调用。
- 云部署：`render.yaml`、`scripts/cloud_smoke.py`、`scripts/deploy_verify.py`、`scripts/cloud_browser_check.js`、`docs/DEPLOYMENT.md`（公网入口、Secrets、验证记录、免费套餐边界与重部署流程）、`docs/screenshots/cloud/`（10 张公网实机截图）。
- 大屏口径由 `sdmz/api.py::_dashboard` 统一计算；改统计口径只需改这一处并同步 README / 本文件。

*最后更新：2026-12-26（云部署版）*
