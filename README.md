# 墨韵 · 四大名著智能问答与分析平台

> 以图谱见人物，以问答入经典。

依据《四大名著分析平台系统开发说明》复现的可运行平台：以真实人物关系图谱为骨架，将 **智能问答、知识图谱、人物词云、数据大屏、知识管理、用户管理、个人中心** 收进同一套古风数字人文界面。后端仅使用 **Python 标准库**，数据落在 **SQLite**，无需安装 Neo4j、MySQL、Node.js 或任何第三方 Python 包。既可本地一键运行，也已通过 **Render** 部署上线：**<https://moyun-classics.onrender.com>**（电脑、手机浏览器均可访问）。

![墨韵 · 首页](docs/screenshots/02-home.png)

| 真实图谱数据 | 本机演示账号 | 界面 |
| --- | --- | --- |
| 原始三元组 794 条 → 去重后 **791 条关系** / **398 位人物** | 管理员 `admin / Admin@123456` · 读者 `demo / Demo@123456` | 本机 26 张 + 公网 10 张实机截图；1440 宽桌面端 + 390 宽手机端 |

> **公网版**：<https://moyun-classics.onrender.com> · 读者体验 `demo / Demo@123456` · 管理员 `admin` 使用部署时单独设置的云端密码（**不是**本机默认密码；交付时单独告知，并保存在本机 `run/cloud_admin_password.txt`）。公网部署验收 **25 / 25**、真实浏览器验收 **12 / 12**，详见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)。

---

## 一分钟启动

**推荐方式：双击 `启动墨韵.bat`。** 脚本会自动找到本机 Python、检查 8000 端口并启动服务，随后在浏览器打开 `http://127.0.0.1:8000`。

也可以在项目目录用命令行启动：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start.ps1
# 或：python run.py --port 8000 --open
```

- 运行环境：Windows 10/11；**Python 3.8+**（已在本机 Python 3.12 与 3.8 实测）；Chrome / Edge 等现代浏览器。
- **无需 `pip install`**：后端全部基于标准库（`http.server`、`sqlite3`、`hashlib`、`urllib` 等），ECharts 与词云插件、书画素材均已放在项目内。
- 首次启动会自动在 `data/sdmz.db` 建库、导入四部名著的真实关系数据、41 个虚构演示账号与统计种子；之后保留你的使用数据。
- 默认在 `8000–8009` 中自动选择空闲端口；若墨韵已在运行，会直接打开浏览器而不重复启动；终端里 `Ctrl+C` 停止服务。
- 服务器已启动、只想打开页面：`http://127.0.0.1:8000`。
- 可选参数：`启动墨韵.bat -Port 8010 -NoBrowser`（或给 `start.ps1` 传同样参数）；环境变量 `MOYUN_NO_BROWSER=1` 也可禁用自动开浏览器。
- 可选 DeepSeek：把 `DEEPSEEK_API_KEY` 保存为**当前用户的环境变量**后，`scripts/start.ps1` 会在启动时自动读取并启用大模型增强；也可以在终端临时 `$env:DEEPSEEK_API_KEY = "sk-..."` 后启动。Key 只从环境变量读取，不写入项目文件、数据库或日志。
- 重置为出厂演示数据：先停止服务，执行 `python run.py --reset-db`（重置后启动），或 `python -m sdmz.db --reset`（只重置）。删除 `data/sdmz.db` 后重启也会自动重建。

### 演示账号

| 角色 | 账号 | 密码 | 能做什么 |
| --- | --- | --- | --- |
| 管理员 | `admin` | `Admin@123456` | 全部读者功能 + 后台管理（知识节点 / 关系 / 用户） |
| 普通读者 | `demo` | `Demo@123456` | 问答、图谱、词云、大屏、个人中心 |
| 种子读者 | `reader01` … `reader38` | 不可登录 | 用于大屏地域 / 年龄 / 职业等读者画像统计（数据为虚构） |
| 已停用读者 | `reader39` | 不可登录 | 用于演示管理员停用账号（status=0） |

> 本机登录页提供“管理员 / 读者”演示账号一键进入；**公网登录页只保留读者 `demo` 一键体验**（管理员需输入独立云端密码，不展示本机默认密码）。也可以注册自己的新账号。**41 个演示账号均为虚构**，没有复制原项目中的真实姓名、手机号、邮箱、住址或身份证信息。

---

## 公网部署（Render）· 已上线

> **公网地址**：<https://moyun-classics.onrender.com>（电脑、手机浏览器均可访问）
>
> **当前状态**：Live · 2026-12-26 20:26 北京时间 · 应用代码提交 `ade30e7`（最新提交见 `main` HEAD）· 部署验收 **25 / 25**、真实浏览器验收 **12 / 12**
>
> **仓库**：[`Confident-and-optimistic/moyun-classics`](https://github.com/Confident-and-optimistic/moyun-classics)（public）
>
> **Render**：Service `moyun-classics`（`srv-dcnqpt4ipgvc73ddsqeg`）· Blueprint `exs-dcnqpnkipgvc73ddsdp0` · Singapore · Free

**公网账号**：读者体验 `demo / Demo@123456`（公开可用）；管理员 `admin` 的密码为 24 位随机云端密码（**不是**本机默认 `Admin@123456`，该默认密码在公网实测返回 HTTP 401），通过 Render Secret `MOYUN_ADMIN_PASSWORD` 注入，交付时单独告知，并保存在本机 `run/cloud_admin_password.txt`（`run/` 已被 `.gitignore` 排除，不在仓库内）。**公网登录页不展示管理员一键入口与本机默认密码**（只保留读者 `demo` 一键体验），本机 `127.0.0.1` / `localhost` 访问时仍保留管理员、读者两个一键入口。

项目自带 [`render.yaml`](render.yaml) Blueprint，Render 会读取仓库根目录的配置并自动构建、启动；当前线上即按此部署。完整时间线、密钥说明与维护 / 回滚步骤见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)。

- **运行形态**：Python 3.12.6，`python run.py` 监听 `0.0.0.0:$PORT`；健康检查 `/api/health`；首次构建约 39 秒，之后每次推送 `main` 自动部署。
- **构建命令**：`pip install -r requirements.txt`（仅注释，无第三方依赖）；`requirements.txt` / `Procfile` 同时兼容其他 PaaS。
- **首次启动**：自动在实例磁盘创建 SQLite 数据库并导入 398 位人物、791 条关系与 41 个虚构读者账号；无需预先上传数据库。当前线上为干净种子 + 验收真实写入的 2 条演示问答（大屏“最近提问”可见）。
- **云端管理员密码**：通过 Render Secret `MOYUN_ADMIN_PASSWORD` 注入，**不会使用本地默认密码**；`scripts/start.ps1` 仍保留本地默认密码，互不影响。`MOYUN_DEMO_PASSWORD` 可覆盖演示用户密码（未设时默认 `Demo@123456`）。
- **云端 DeepSeek**：Render Secret `DEEPSEEK_API_KEY` 已配置并实测（公网开放问题返回 `source=deepseek`、真实 Markdown 长答）；全站每日上限由 `MOYUN_LLM_DAILY_LIMIT=50` 控制，超限自动回退本地知识库并提示。Key 不写入仓库、数据库、日志或页面。
- **业务时区**：Render 容器为 UTC，代码固定按北京时间（UTC+8）写入 / 展示时间；修复后公网 `/api/health` 与北京时间偏差 1–2 秒，大屏“最近提问”显示“刚刚”。
- **静态资源更新**：入口页与应用 `.js` / `.css` 以 `Cache-Control: no-cache` 返回，且入口引用带 `?v=20261226` 版本参数；重新部署后普通刷新即可载入新代码，不会继续执行旧缓存脚本。

| 环境变量 | 是否必需 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 建议 | DeepSeek Key，只在 Render 控制台 Secret 中填写；不提交仓库、不写日志 |
| `MOYUN_ADMIN_PASSWORD` | 云端必需 | 云端管理员 `admin` 的初始密码（8–72 位）；只在首次建库时写入口令哈希 |
| `MOYUN_DEMO_PASSWORD` | 可选 | 云端演示账号 `demo` 的初始密码；默认 `Demo@123456` |
| `MOYUN_LLM_DAILY_LIMIT` | 建议 | 全站每日 DeepSeek 增强次数上限；`render.yaml` 示例为 50；`0` 或留空表示不限 |
| `HOST` / `PORT` | 平台注入 | `render.yaml` 设置 `HOST=0.0.0.0`；Render 自动注入 `PORT`；本地默认仍为 `127.0.0.1:8000` |

**部署步骤（Blueprint 一键方式，本次已按此上线）**

1. 打开 <https://dashboard.render.com>，用 GitHub 账号登录（本仓库所有者为 `Confident-and-optimistic`，已连接 Render）。
2. **New + → Blueprint**，选择 `Confident-and-optimistic/moyun-classics`；Blueprint Name 填 `moyun-classics`，分支 `main`，Render 自动识别 `render.yaml`。
3. 按提示填写 `DEEPSEEK_API_KEY` 与 `MOYUN_ADMIN_PASSWORD`（可另设 `MOYUN_LLM_DAILY_LIMIT`）；点击 **Deploy Blueprint**。
4. 等待构建 / 健康检查完成（本次 38.8 秒）；访问 `https://moyun-classics.onrender.com` 即可，手机浏览器同样可用。

**免费套餐的重要行为**：Render Free 实例 **15 分钟无请求会休眠**，下一次访问冷启动约需 30–60 秒；**实例磁盘是临时的**，重新部署、重启或休眠重建后 SQLite 会回到首次 seed 状态（问答记录、注册用户、后台改动会重置；图谱与演示账号始终完整）。如需长期保存用户与手记，可升级带 Persistent Disk 的实例、改用带持久磁盘的 PythonAnywhere 等托管，或自行挂载外部数据库。公网账号请勿填写真实身份证号、手机号等敏感信息（资料页字段均为本地演示字段）。**请勿把公网管理员密码写入 README、Issue 或公开截图；如需重置管理员密码或轮换 Key，见 `docs/DEPLOYMENT.md` §6。**

---

## 功能地图

| 模块 | 入口 | 你可以做什么 | 核心实现 |
| --- | --- | --- | --- |
| 登录 / 注册 | `#/login` | 分屏古风登录、注册；记住用户名；密码显隐；用户协议弹窗；演示账号一键进入；服务端表单校验 | PBKDF2-SHA256 口令哈希；随机会话令牌（7 天）；登录日志 |
| 首页 | `#/home` | 四书轮播大图、一句话推荐问题、四部名著卡片、图书详情弹窗（引诗 / 主题 / 经典情节 / 热门人物 / 阅读建议） | `/api/home`、`/api/books/{key}`；真实节点与关系计数 |
| 智能问答 | `#/qa` | 自然语言提问；图谱关系推理、多跳、关系路径、人物档案、文学比较、名著导读、FAQ；Markdown 富文本；图谱依据；继续追问；复制；回看 / 删除 / 清空历史 | `sdmz/qa.py` 图谱 + 规则意图识别 + 60 位人物档案 + 12 篇 FAQ；可选 DeepSeek 增强 |
| 知识图谱 | `#/graph` | 全部作品 / 单书 / 人物聚焦；一阶、二阶关系；跨书搜索；图例开关；悬停看关系；点击人物查看小传与关系档案；缩放、拖拽、重置 | `/api/graph`；ECharts 力导向图；类别配色；BFS 邻域（上限 90 人） |
| 人物词云 | `#/wordcloud` | 四部作品四色词云；综合热度 / 关系度 / 提问热度三种权重；点击词或高频 chip 直达图谱或人物档案 | `/api/wordcloud`；`echarts-wordcloud` |
| 数据大屏 | `#/dashboard` | 四张核心指标卡、近 7 日系统热度、地域分布、职业分布、作品热度、角色热度、读者画像（年龄 + 性别）、最近提问；可点图跳转 / 回问 | `/api/dashboard/overview`；6 张 ECharts 图 + 年龄条 + DOM 列表 |
| 后台管理（管理员） | `#/admin` | 人物节点与关系的新增 / 编辑 / 删除 / 检索 / 筛选 / 分页；用户角色调整、启用 / 停用 | `/api/admin/*`；事务、唯一约束与外键式校验；管理员自保护 |
| 个人中心 | `#/profile` | 编辑资料与头像（客户端裁切 256×256）、修改密码、问答记录展开 / 继续追问 / 删除 / 清空 | `/api/auth/profile`、`/api/auth/password`、`/api/qa/history` |

所有业务页面共用同一套宣纸 / 墨色 / 朱砂 / 青绿 / 鎏金设计语言；桌面与 390px 手机端均已适配，手机端有抽屉导航、底部人物抽屉图谱、单列词云与自适应大屏。

![首页全页](docs/screenshots/02b-home-full.png)

---

## 界面截图

以下均为本机实机截图（Chrome，1440×1000 桌面端；完整 26 张在 [`docs/screenshots/`](docs/screenshots/)）。

| 登录 · 展卷入梦 | 图书详情 · 一册一世界 |
| --- | --- |
| ![登录](docs/screenshots/01-login.png) | ![图书详情](docs/screenshots/03-book-modal.png) |

| 智能问答 · 人物档案（Markdown 回答 + 图谱依据 + 追问） | 知识图谱 · 贾宝玉一阶关系 |
| --- | --- |
| ![智能问答](docs/screenshots/05-qa-answer.png) | ![图谱聚焦](docs/screenshots/07-graph-focus.png) |

| 知识图谱 · 王夫人档案侧栏 | 知识图谱 · 全库 398 人 / 791 关系 |
| --- | --- |
| ![图谱侧栏](docs/screenshots/08-graph-side.png) | ![图谱全库](docs/screenshots/06-graph-all.png) |

| 人物词云 · 四书四色 | 数据大屏 · 一屏读懂平台温度 |
| --- | --- |
| ![人物词云](docs/screenshots/09-wordcloud.png) | ![数据大屏](docs/screenshots/10-dashboard.png) |

| 后台 · 关系管理（791 条） | 后台 · 用户管理（41 位） |
| --- | --- |
| ![关系管理](docs/screenshots/12-admin-relations.png) | ![用户管理](docs/screenshots/13-admin-users.png) |

| 个人中心 · 基本资料 | 个人中心 · 问答手记 |
| --- | --- |
| ![个人资料](docs/screenshots/14-profile.png) | ![问答手记](docs/screenshots/15-profile-history.png) |

手机端截图：`mobile-01-login.png` … `mobile-10-profile.png`（390×844，2× 像素密度），包括问答、聚焦图谱、词云、大屏、后台与个人中心。

### 公网实机截图（Render 线上）

公网版（<https://moyun-classics.onrender.com>）已用真实浏览器（Chrome headless，经本机代理访问公网域名）验收并截图；完整 10 张在 [`docs/screenshots/cloud/`](docs/screenshots/cloud/)。

| 公网 · DeepSeek 增强问答 | 公网 · 数据大屏（北京时间） |
| --- | --- |
| ![公网 DeepSeek 问答](docs/screenshots/cloud/03-qa-deepseek.png) | ![公网数据大屏](docs/screenshots/cloud/06-dashboard.png) |

| 公网 · 全库知识图谱 | 公网 · 四书词云 |
| --- | --- |
| ![公网图谱](docs/screenshots/cloud/04-graph.png) | ![公网词云](docs/screenshots/cloud/05-wordcloud.png) |

其余：`01-login.png`、`02-home.png`、`07-mobile-login.png` … `10-mobile-dashboard.png`（手机 390 宽）。

---

## 智能问答：它如何“想”问题

默认**完全离线**：先识别意图与实体，再在真实关系图谱上做双向关系推理；人物档案、作品导读与 FAQ 来自 `sdmz/content.py` 的本地知识库。回答中的 **“图谱依据 / 路径依据”** 会列出用到的关系，方便核对与追溯。

| 你可以这样问 | 回答要点 |
| --- | --- |
| 贾宝玉的父亲是谁？ | 贾政（图谱依据：贾宝玉 是 贾政 的 儿子） |
| 贾宝玉是谁的儿子？ | 贾政、王夫人（反向推理 `X 是谁的 R`） |
| 贾宝玉的父亲和母亲分别是谁？ | 并列追问：贾政、王夫人 |
| 贾宝玉的父亲的妻子是谁？ | 链式推理：父亲 → 贾政 → 妻子 → 王夫人 |
| 贾宝玉的父亲的哥哥是谁？ | 图谱未标注长幼，自动回退「兄弟」并明确说明 → 贾赦 |
| 谁的父亲是贾政？ | 贾珠、贾宝玉、贾元春、贾探春、贾环 |
| 林黛玉和薛宝钗是什么关系？ | 无直接边 → 2 步最短路径：林黛玉 → 贾宝玉 → 薛宝钗，并给出路径依据 |
| 林黛玉和贾宝玉是什么关系？ | 直接关系：表兄妹 |
| 贾宝玉认识谁？ / 贾宝玉有哪些关系？ | 按关系类别分组汇总；折叠“父母 / 妻子+妾”等重复语义 |
| 谁的关系最多？ | 按图谱直接关系数量排行：宋江 56、孙悟空 43、唐僧 38…（附口径说明） |
| 莺儿是谁？ / 介绍一下林黛玉 | 人物档案：别号、身份、性格、关键经历、结局、图谱关系速览 |
| 比较林黛玉和薛宝钗 | 性格底色、命运走向、相同点、主要差异（Markdown 对照长答） |
| 《西游记》主要讲了什么？ | 名著档案：作者 / 回数 / 结构 / 主题 / 主要人物 / 阅读建议 |
| 四大名著有什么共同点？ | 四部作品总览与比较 |
| 大闹天宫 / 三打白骨精 / 武松打虎 / 黛玉葬花… | 12 篇典故、人物与主题 FAQ，带延伸追问 |

- **关系问法覆盖**：`X 的 R 是谁`、`谁是 X 的 R`、`X 是谁的 R`、`谁的 R 是 X`、链式多跳、并列分支、`X 和 Y 是什么关系`、认识谁 / 关系最密切、关系排行等。
- **反查与长幼**：数据中同时存在正反关系记录；对未显式记录的逆关系（如“孩子 / 父母”）做受控逆推。哥哥 / 姐姐等长幼问法若图中只有“兄弟 / 姐妹”，会按兄弟关系回答并注明“图谱未标注长幼”，不会武断称长幼。
- **不编造**：图谱查不到就明确说明没有收录，并给出可问的关系或退回升级路径，而不是强行编一条边。
- **推荐追问**：每次回答附带 3 条相关追问；侧栏和空态提供示例问题，登录后所有问答都会写入“问答手记”。
- **可选大模型增强**：启动服务前设置环境变量 `DEEPSEEK_API_KEY`（也兼容 `OPENAI_API_KEY`），可选 `DEEPSEEK_BASE_URL`（默认 `https://api.deepseek.com`）与 `DEEPSEEK_MODEL`（默认 `deepseek-chat`）。只有本地没有结果时才会调用 `/chat/completions`，并把本地检索上下文交给大模型；调用失败会静默回退本地导览，不影响任何本地功能。未配置 Key 时完全本地、不联网；Windows 用户级环境变量中的 `DEEPSEEK_API_KEY` 会被 `scripts/start.ps1` 自动读取。云端可用 `MOYUN_LLM_DAILY_LIMIT` 限制全站每日增强次数；额度用完后会注明并回退本地知识库，不会中断问答。
- **已知边界**：默认知识库覆盖 60 位重点人物的深度档案 + 12 篇 FAQ；其余 338 位人物可查图谱关系与基础问答，但没有完整小传。事件 / 地点 / 典故以 FAQ 与作品导读呈现，未另建独立事件图节点。

---

## 数据从哪里来

| 项目 | 数值 | 说明 |
| --- | --- | --- |
| 原始三元组 | 794 | 来自原项目 `import/triples1..4.txt`（四书共 794 行，无坏行） |
| 去重后关系 | **791** | 去重 3 条重复关系（红楼 1、水浒 2）；页面“三元组 794 / 关系 791”两个口径均保留 |
| 人物节点 | **398** | 按人物名去重；跨书无同名人物 |
| 四书规模 | 红楼 105 人 / 187 边；三国 122 / 146；水浒 138 / 302；西游 33 / 156 | 均来自原始数据，未补造 |
| 用户 | 41（管理员 1、读者 40） | 按原说明截图重建的虚构人口统计：性别 男 28 / 女 12 / 未填 1；年龄、职业、地域分布亦对齐 |
| 历史提问 | 118 条聚合 | 取原 `sdmz.sql` 的 `tb_qa_log` 做聚合，写入 `data/seed_metrics.json`：作品热度 三国 61 / 红楼 38 / 西游 10 / 水浒 9，以及角色需求排行 |
| 登录日志 | 过去 14 天种子 + 真实登录 | 用于系统热度曲线 / 最近登录；首次启动即有大屏曲线可看 |

- **人口统计与热度口径**：原文档截图中“作品热度 63 / 53 / 19 / 9”与旧 SQL 实际日志聚合（61 / 38 / 10 / 9）不一致；本平台以真实聚合为准，未照抄截图数字。大屏「系统热度」为近 7 日 `登录次数 + 提问次数 × 2` 的加权热度；「作品热度」为历史提问 + 平台内新提问的累计值；「角色热度」为按人物名聚合的提问需求。
- **三元组语义**：每行 `A,B,relation` 表示 **“A 是 B 的 relation”**。例如 `贾宝玉,贾政,儿子` 读作“贾宝玉是贾政的儿子”；`贾宝玉,薛宝钗,丈夫` 读作“贾宝玉是薛宝钗的丈夫”。图谱与问答都基于这一语义，同时结合反向关系推理。
- **原始素材复用**：首页古画横幅（原 `m1–m5.png`）、四书封面、卡通头像、ECharts 与 wordcloud 插件均取自原项目 / 本机环境，压缩后随项目存放；字体使用系统楷体 / 宋体回退，不依赖外网。
- **未复制 PII**：原 MySQL 中的真实用户资料（身份证、手机号等）没有进入新库；演示用户全部重新虚构。

> 数据口径与原始文档的对应、原项目技术栈对比，见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

---

## 验证情况

在交付前完成本机与公网两套回归（详见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 的“验证记录”，结果日志位于 `run/`，公网部署细节见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)）：

- **API 冒烟与权限回归**：54 / 54 通过（`scripts/api_smoke.py`，隔离数据库 + 独立端口；时区修复后已重跑）。
- **浏览器交互回归**：58 / 58 通过（`scripts/browser_interactions.js`，真实 Chrome）：登录、首页、问答、图谱搜索 / 图例 / 深度 / 点击节点侧栏 / 聚焦、词云权重与点词、大屏、后台增删改查与权限、个人中心改密 / 历史等。
- **杂项与移动端回归**：24 / 24 通过（`scripts/browser_misc.js`）：注册、普通用户权限、退出登录、移动端 10 个页面无横向溢出、抽屉导航、移动端问答与图谱等。
- **问答抽查**：58 个典型问法（`scripts/qa_smoke.py`）覆盖关系直查 / 反向 / 多跳 / 路径 / 人物档案 / 比较 / 书目 / FAQ；长幼回退、并列问法、排行与四书总览等重点问题在修复后均已复测。
- **最终截图脚本**：`scripts/capture_screenshots.js` 重新生成 26 张截图，控制台 / 页面 / 网络报错均为 0（`run/capture.out.txt`）。
- **启动器**：`start.ps1` 在 8021 端口、Python 3.8 回退、`启动墨韵.bat` 复用已运行实例三条路径均实测通过。
- **DeepSeek 增强**：已在本机用户级环境变量中配置 `DEEPSEEK_API_KEY`（Key 不写入项目）。开放问题“为什么经典作品总能跨越时代打动读者？”经 HTTP 与真实浏览器两条路径实测，均返回 `source=deepseek`、`intent=deepseek`，前端显示“大模型回答 / DeepSeek 大模型”；`scripts/start.ps1` 从用户级环境变量自动载入 Key 也在隔离端口实测通过。证据：`run/deepseek_live.out.txt`、`run/deepseek_ui.out.txt`。**公网 Render 环境同样通过 Secret 注入并实测**（见下方公网验收）。
- **云部署模式回归**：`scripts/cloud_smoke.py` **17 / 17 通过**（时区修复后重跑）—— 环境变量覆盖管理员 / 演示密码、本地默认密码在云端失效、`HOST`/`PORT` 注入、`MOYUN_LLM_DAILY_LIMIT` 限额回退、启动日志不打印密码与 Key、云端新库自动 seed。证据：`run/cloud_smoke.out.txt`。
- **公网 HTTP / API 验收**：**25 / 25 通过**（`scripts/deploy_verify.py`，目标 `https://moyun-classics.onrender.com`，经本机代理）：健康检查与北京时间（偏差 1–2 秒）、首页与静态资源、794 / 398 / 791 / 41、默认管理员密码 401、云端管理员 / demo 登录、权限 403 / 401、本地问答含贾政、DeepSeek 增强（`source=deepseek`，长答约 1200 字、约 6 秒）、图谱 25 / 56 与 398 / 791、词云四图、数据大屏（regions=8 / jobs=7 / role_heat=14）、历史等（字数 / 耗时随模型生成略有波动，以 `run/deploy.out.txt` 为准）。证据：`run/deploy.out.txt`。
- **公网真实浏览器验收**：**12 / 12 通过**，控制台 / 页面异常 / 失败请求 0（`scripts/cloud_browser_check.js`，Chrome headless，桌面 1440×1000 + 手机 390×844）：公网登录页只展示读者 `demo` 一键入口、不暴露本机默认管理员凭据；云端管理员表单登录、DeepSeek 回答渲染、四书全图 398 / 791、词云 4 张 canvas、大屏 4 指标 + 5 张 canvas、手机问答含贾政且无横向溢出。证据：`run/cloud_browser.out.txt`、[`docs/screenshots/cloud/`](docs/screenshots/cloud/)。
- **公网时区修复**：Render 容器 UTC 导致大屏“更新于 12:06 / 8 小时前”；固定业务时区为北京时间（`db.now_dt()` / `db.today_str()`）并重部署后，`/api/health` 与北京时间偏差 1–2 秒，大屏显示北京时间、“最近提问”显示“刚刚”（`docs/screenshots/cloud/06-dashboard.png`）。

> 这些自动化脚本依赖本机已安装的 `playwright-core` + Chrome（仅开发验证用，不是平台运行依赖）；普通使用只需要 Python 3.8+ 和浏览器。

---

## 项目结构

```text
sdmz-platform/
├─ 启动墨韵.bat              # Windows 双击启动
├─ run.py                    # python run.py [--port 8000] [--open] [--reset-db]
├─ render.yaml               # Render Blueprint（云端一键部署）
├─ requirements.txt / Procfile
├─ .gitignore                # 排除数据库、运行日志、密钥与大体积视频
├─ README.md
├─ data/
│  ├─ triples/               # 四书真实三元组（hongloumeng / sanguoyanyi / shuihuzhuan / xiyouji）
│  ├─ seed_metrics.json      # 历史 QA 聚合得到的作品热度 / 角色需求种子
│  └─ sdmz.db                # SQLite 数据库（首启自动生成；本机保留实际使用记录；不入库）
├─ sdmz/
│  ├─ db.py                  # 建库、种子数据、口令哈希、会话 / 登录 / 问答记录
│  ├─ content.py             # 四书元数据、60 位人物档案、12 篇 FAQ、关系同义组与逆关系
│  ├─ qa.py                  # 图谱加载、逆关系邻接、语义解析、问答路由、可选 DeepSeek
│  ├─ api.py                 # REST API 分发、权限与业务校验
│  └─ server.py              # ThreadingHTTPServer、静态托管、SPA 回退、访问日志
├─ static/
│  ├─ index.html
│  ├─ css/app.css            # 宣纸 / 墨 / 朱砂视觉系统 + 响应式
│  ├─ js/                    # core.js, app.js, pages-home/qa/graph/wordcloud/dashboard/account.js
│  ├─ vendor/                # echarts.min.js (4.3.2), echarts-wordcloud.min.js
│  └─ assets/                # 古画横幅、四书封面、头像、favicon
├─ scripts/
│  ├─ start.ps1              # 启动器（Windows PowerShell 5.1 兼容）
│  ├─ cloud_smoke.py         # 17 项云部署模式回归（密码 env / 端口 / LLM 限额）
│  ├─ deploy_verify.py       # 25 项公网 HTTP / API 验收（目标 onrender.com）
│  ├─ cloud_browser_check.js # 12 项公网真实浏览器验收（桌面 + 手机，10 张截图）
│  ├─ api_smoke.py           # 54 项 API 回归
│  ├─ browser_interactions.js# 58 项浏览器交互回归
│  ├─ browser_misc.js        # 24 项注册 / 权限 / 移动端回归
│  ├─ capture_screenshots.js # 生成最终 26 张截图
│  ├─ qa_smoke.py            # 58 个问答样例人工抽查
│  └─ prepare_assets.py / extract_legacy_metrics.py / summarize_graph.py 等数据准备脚本
├─ docs/
│  ├─ ARCHITECTURE.md        # 架构、数据模型、API、问答引擎、验证记录、边界
│  ├─ DEPLOYMENT.md          # 公网部署、Secrets、验收证据、免费层行为与维护 / 回滚
│  └─ screenshots/           # 26 张本机实机截图 + cloud/ 10 张公网实机截图
├─ run/                      # 测试输出、启动日志（运行时目录）
└─ tests/                    # 预留
```

更细的模块职责、接口、表结构与测试记录见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

---

## 设计取舍与已知边界

- **为什么不用原来的 Django + Neo4j + MySQL + Vue？** 原项目需要同时运行 MySQL、Neo4j、Django 与 Vue 构建链，且电脑上缺少这些服务、所需版本较老（Node 16 / Python 3.8 / Neo4j 3.5）、原前端界面也与说明文档中的截图不一致。本平台用 Python 标准库重写后端与图查询，用 SQLite 落库，前端改为零构建的原生 SPA + ECharts，既保留真实数据与全部核心功能，又做到“双击即用、离线可演示”。详见架构文档。
- **权限模型**：Bearer 会话令牌（`secrets.token_urlsafe(32)` 生成，存于 `auth_sessions` 表，7 天过期），前端保存在 `localStorage`；管理员接口全部服务端鉴权；管理员不能停用 / 降级自己，系统至少保留一名启用管理员；停用用户会吊销会话；改密保留当前会话、吊销其他会话。
- **安全提醒**：本项目定位为**本地演示 / 课程作品**。本地默认只监听 `127.0.0.1`；公网部署时由 Render 提供 HTTPS 反代，管理员初始密码由 Secret `MOYUN_ADMIN_PASSWORD` 注入且不会打印到日志（默认管理员密码在公网 401），DeepSeek 调用有全站每日上限。但它仍未实现注册 / 登录限流、验证码、邮件 / 短信找回、CSP、HttpOnly Cookie 与自动备份；请不要把它当作承载敏感个人信息的生产系统，公网体验请使用演示数据。完整的安全边界与凭据轮换见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) §4 / §6。
- **网络与隐私**：默认零外部请求、零上传。只有显式配置 `DEEPSEEK_API_KEY` 时，本地没有答案的问题才会把脱敏后的提问与本地上下文发往所配置的模型服务；配置说明见上文。书封 / 古画来自原项目素材，仅作课程展示用途。
- **浏览器建议**：Chrome / Edge 桌面版最新版；小屏手机端已适配，但 398 人的全图在手机上建议用单书 / 聚焦模式阅读。

---

*墨韵 · 四大名著智能问答与分析平台 · v1.0.0 · Python 3 + SQLite + 原生 SPA + ECharts*
