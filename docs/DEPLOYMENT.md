# 墨韵 · 公网部署与验收记录

> 状态：**已上线**（Render Blueprint 自动部署 · 2026-12-26 20:26 北京时间；应用代码提交 `ade30e7`，最新提交见 `main` HEAD）
> 公网地址：**<https://moyun-classics.onrender.com>**
> 仓库：**<https://github.com/Confident-and-optimistic/moyun-classics>**

本文记录“墨韵”从本机复现版到公网可访问版的部署形态、配置、安全边界和可复核证据。管理员密码属于敏感信息，**只在交付时单独告知并保存在本机 `run/cloud_admin_password.txt`**，不写入仓库与本文档。

---

## 1. 线上服务一览

| 项目 | 值 |
| --- | --- |
| 公网地址 | <https://moyun-classics.onrender.com> |
| 健康检查 | <https://moyun-classics.onrender.com/api/health> |
| GitHub 仓库 | <https://github.com/Confident-and-optimistic/moyun-classics>（public） |
| Render 服务 | `moyun-classics` · Service ID `srv-dcnqpt4ipgvc73ddsqeg` |
| Render Blueprint | `moyun-classics` · Blueprint ID `exs-dcnqpnkipgvc73ddsdp0` |
| 部署方式 | Blueprint（读取仓库根目录 `render.yaml`），`autoDeploy: true` |
| 区域 / 套餐 | Singapore · Free |
| 运行时 | Python 3.12.6；`pip install -r requirements.txt`（无第三方依赖）；`python run.py`；初始构建约 39 秒 |
| 应用代码提交 | `ade30e7 fix: prevent stale cached app scripts after deployment`（包含前置应用提交 `0aeb375` 云端适配、`559e6df` 时区修复、`a2b6eff` 公网登录页凭据修复；最新提交见仓库 HEAD） |
| 线上数据 | 首次启动自动 seed：**398 位人物 / 791 条关系 / 794 条原始三元组 / 41 个虚构读者账号**；只读体验数据全部可用 |
| 读者体验账号 | `demo` / `Demo@123456`（公开可用，角色为普通读者） |
| 管理员账号 | `admin` / **独立云端密码**（不是本地默认 `Admin@123456`；密码由 Render Secret `MOYUN_ADMIN_PASSWORD` 注入，见 §4） |
| DeepSeek 增强 | **已启用并实测**；Key 来自 Render Secret `DEEPSEEK_API_KEY`；全站每日上限 **50 次**（`MOYUN_LLM_DAILY_LIMIT=50`） |
| 业务时区 | 北京时间（UTC+8，代码内固定 `CN_TZ = timezone(timedelta(hours=8))`，与云主机系统时区无关） |

打开公网地址即可直接访问登录页；电脑与手机浏览器使用同一套响应式界面。**Render 免费实例 15 分钟无请求会休眠**，休眠后的第一次访问需要约 30–60 秒冷启动，这是 Render Free 的预期行为。公网首页、登录、问答、图谱、词云、数据大屏与个人中心均已逐项验证。

---

## 2. 公网部署做了什么

### 2.1 代码与配置改造

- `sdmz/server.py`：`--host` / `--port` 默认读取 `MOYUN_HOST`/`HOST`、`MOYUN_PORT`/`PORT`；平台注入 `PORT` 后监听 `0.0.0.0:$PORT`，本地无环境变量时仍为 `127.0.0.1:8000`。启动日志不再打印任何密码；改为显示监听地址、演示账号说明与 DeepSeek 开关 / 每日上限。
- `sdmz/db.py`：`_seed_users` 支持 `MOYUN_ADMIN_PASSWORD` / `MOYUN_DEMO_PASSWORD` 覆盖首次建库时的初始口令（8–72 位，只写 PBKDF2 哈希）；本地默认密码不受影响。`now_dt()` 明确按北京时间返回，避免 UTC 云主机造成 8 小时时差。
- `sdmz/qa.py`：新增 `MOYUN_LLM_DAILY_LIMIT` 全站每日额度；`_llm_used_today()` 按与 `qa_logs.created_at` 相同的北京时间口径统计 `source IN ('deepseek','hybrid')`；达到上限后不再请求大模型，本地兜底答案追加“今日 DeepSeek 增强体验额度已用完”的提示；额度判断与日志只在本地兜底分支生效。
- `sdmz/api.py`：数据大屏的近 7 日热度与“今日”统一使用 `db.now_dt()` 的北京时间。
- 新增 `render.yaml`、`requirements.txt`（仅注释）、`Procfile`、`.gitignore`。`render.yaml` 声明 Free Python Web Service、Blueprint 路径、健康检查、自动部署以及 `DEEPSEEK_API_KEY` / `MOYUN_ADMIN_PASSWORD` 两个 `sync: false` Secret 占位。
- 仓库去敏：`.gitignore` 排除 `run/`、`data/*.db*`、`.env*`、`*.key`、`__pycache__/`、`static/assets/video/`；本地数据库、历史运行记录、25.5MB 登录视频与临时凭据都不进入 Git。已核对已跟踪文件不含 API Key 模式内容。

### 2.2 云端环境变量（实际生效）

| 变量 | 值 / 来源 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | Render Secret（创建 Blueprint 时填写，不显示） | 取自本机用户级环境变量；仅用于服务端大模型调用 |
| `MOYUN_ADMIN_PASSWORD` | Render Secret（创建 Blueprint 时填写，不显示） | 24 位随机密码；仅首次建库时写入口令哈希；本地另存于被忽略的 `run/cloud_admin_password.txt` |
| `MOYUN_LLM_DAILY_LIMIT` | `render.yaml` → `50` | 全站每日 DeepSeek 增强次数上限 |
| `HOST` | `render.yaml` → `0.0.0.0` | Render 路由需要 |
| `PORT` | Render 自动注入 | 默认 10000；`run.py` 会读取 |
| `PYTHON_VERSION` | `render.yaml` → `3.12.6` | 与本地验证版本一致 |
| `PYTHONUNBUFFERED` | `render.yaml` → `1` | 实时日志 |
| `MOYUN_DEMO_PASSWORD` | 未设置 | 演示账号保留 `Demo@123456` |

> `render.yaml` 中两个密钥为 `sync: false`：值只保存在 Render Secret 中，反复同步 Blueprint 不会用仓库覆盖或清空它们。

---

## 3. 部署过程（2026-12-26，北京时间）

1. **创建公开仓库**：在已登录的 GitHub（`Confident-and-optimistic`）创建 `moyun-classics`（public），描述“墨韵 · 四大名著智能问答与分析平台（Python + SQLite + ECharts）”。
2. **云端适配**：加入上述改造与 `render.yaml` 等文件；`scripts/cloud_smoke.py` 17/17、`scripts/api_smoke.py` 54/54 通过；扫描已跟踪文件无 `sk-...` Key。
3. **首次推送与授权**：`git push -u origin main` 经 Git Credential Manager 打开浏览器授权（用户在 GitHub 页面完成确认；本机 GitHub 直连受网络干扰，最终通过本机代理 `127.0.0.1:7897` 成功推送）。首个提交：`0aeb375 feat: add cloud deployment configuration and safeguards`（82 个文件）。
4. **创建 Blueprint**：在 Render 已有工作区（已连接 GitHub 账号）选择仓库 `Confident-and-optimistic/moyun-classics`，Blueprint 名称 `moyun-classics`，填写 `DEEPSEEK_API_KEY`、`MOYUN_ADMIN_PASSWORD` 两个 Secret，点击 **Deploy Blueprint**。
5. **首次上线**：Blueprint 同步创建 Web 服务 `srv-dcnqpt4ipgvc73ddsqeg`，约 39 秒后显示 **Live**；地址 `https://moyun-classics.onrender.com`。首轮公网验收 **24/24** 通过，DeepSeek 在公网真实返回 1388 字回答。
6. **修复云端时区**：首轮公网数据大屏截图显示“更新于 12:06”“8 小时前”。原因是 Render 容器系统时区为 UTC，而 SQLite 写入的是 `datetime.now()` 的 naive 时间，前端按北京时间解析。随后提交 `559e6df`：`db.now_dt()` 固定为 UTC+8；`api._dashboard` 的 `today` 改用 `db.now_dt().date()`；`qa._llm_used_today()` 改用 `db.today_str()`，保证每日额度也按北京时间切换。
7. **自动重部署**：推送到 `main` 后 Render 自动重新构建（Blueprint autoDeploy）。轮询 `/api/health`：20:09:20 起服务端返回 `2026-12-26 20:09:19`（与北京时间偏差 2 秒），新实例 Live；实例磁盘重置为干净种子库。
8. **最终验收**：`scripts/deploy_verify.py` **25/25** 通过；`scripts/cloud_browser_check.js` **12/12** 通过，控制台 / 页面异常 / 失败请求 **0 条**；桌面 + 390 宽手机视口共 10 张公网截图生成。验收后清理了探针留下的两条管理员问答记录，再由浏览器验收写入 1 条 DeepSeek 问答与 1 条手机端本地问答作为线上演示数据（当前大屏“最近提问”可见）。
9. **公网登录页凭据修复**：实际在联想浏览器打开公网登录页后发现，旧版沿用了本机的“管理员 · admin”一键按钮和 `Admin@123456` 提示；但云端管理员密码已被独立随机密码覆盖，点击该按钮会 401，且“本地演示环境 / 数据存储于本机”文案与云端不符。提交 `a2b6eff fix: hide default admin quick-login on public cloud login page`：`static/js/core.js` 的 `renderAuth` 按 `localhost / 127.0.0.1 / [::1] / file:` 判定本机；**公网登录页只渲染“读者 · demo”一键入口**与“云端演示环境 · HTTPS / 管理员密码由部署者单独保管”文案，本机登录页仍保留管理员、读者两个一键入口。`scripts/cloud_browser_check.js` 增加断言（同一项 12 项检查内）：公网登录页不得出现管理员一键按钮，也不得在说明中出现 `Admin@123456`。Render 自动重部署后（`run/redeploy_fix_poll.out.txt` 显示 20:20:15 起新实例生效），`cloud_browser_check.js` 再次 **12/12** 通过并刷新 10 张公网截图；`01-login.png`、`07-mobile-login.png` 已不再显示管理员一键入口或默认密码。
10. **静态资源缓存策略修复**：修复上线后，用户已打开的公网标签页刷新仍显示旧登录页（旧 `core.js` 被浏览器按 `Cache-Control: public, max-age=3600` 缓存 1 小时）。`sdmz/server.py` 改为：入口页与应用 `.js` / `.css` 返回 `Cache-Control: no-cache`；`static/index.html` 给本应用脚本与样式加 `?v=20261226` 版本参数，强制旧缓存失效；ECharts 库保留 1 天缓存、图片保留 1 小时（提交 `ade30e7`）。该提交随 `main` 自动重部署（`run/redeploy_final_poll.out.txt` 记录 20:26 起 `index_cc=no-cache`、`js_cc=no-cache`、新实例生效），并在用户实际浏览器刷新确认新的公网登录页（无管理员一键入口）。

---

## 4. 凭据与安全

- **管理员密码**：24 位随机字符串，由脚本生成，只写入两份位置：Render Secret `MOYUN_ADMIN_PASSWORD` 和本机 `run/cloud_admin_password.txt`（`run/` 已被 `.gitignore` 排除）。交付消息中单独告知。**请勿把它写进 README、Issue 或截图。**
- 登录 / 改密：密码经 PBKDF2-SHA256（12 万轮）哈希后入库；云端只保存哈希。若在个人中心修改管理员密码，线上哈希会更新，本机 `run/cloud_admin_password.txt` 将不再有效（以后以新密码为准；也可在 Render 中改 Secret 后重部署 / 删库重置）。
- **DeepSeek Key**：仅存在于本机用户级环境变量与 Render Secret `DEEPSEEK_API_KEY`，不进入 Git、不写入数据库、不出现在应用日志或页面；部署时的临时读取副本 `run/cloud_ds_key.tmp` 已删除。验证脚本只输出长度 / 来源，不输出 Key。
- 管理员默认本地密码 `Admin@123456` 在云端 **HTTP 401**（已验证），只有云端管理员密码可登录；演示读者 `demo / Demo@123456` 故意公开，仅具备普通读者权限（已验证访问 `/api/admin/*` 返回 403）。
- 未登录访问 `/api/graph` 返回 401；公网走 Render 提供的 HTTPS。
- 免费公网体验仍属于**演示级安全**：没有注册 / 登录限流、验证码、CSRF、CSP、HttpOnly Cookie、自动备份或审计；请使用虚构演示资料，不要填写真实身份证号、手机号等敏感信息；不要复用重要密码。
- DeepSeek 成本控制：全站每日上限 50 次（按成功写入 `qa_logs` 的 `source='deepseek'` 统计）；并发请求可能略超（非原子计数），对课程演示足够。超限时自动回退本地知识库并给出提示，不会报错。可在 Render → Environment 改 `MOYUN_LLM_DAILY_LIMIT`（`0` 表示不限；修改后需重启 / 重部署生效）。
- 本地 `.env` 未被创建、未被读取；没有向仓库提交任何数据库、运行日志或密钥文件。

---

## 5. 验收证据

### 5.1 公网 HTTP / API 验收：25 / 25

脚本：`scripts/deploy_verify.py`；原始输出：`run/deploy.out.txt`（最近一次运行）。目标 `https://moyun-classics.onrender.com`（经本机代理访问公网）。摘要：

| 类别 | 结果 |
| --- | --- |
| 健康检查、北京时间 | `HTTP 200`；`server` 时间为北京时间，偏差 1–2 秒 |
| 首页与静态资源 | SPA 约 1.8 KB（1773 字节，入口脚本 / 样式带 `?v=20261226`）；`app.css` 91657 字节；`app.js` 5476 字节；红楼封面 25254 字节；红楼横幅 464366 字节 |
| 首页统计 | `triples=794 / nodes=398 / relations=791 / users=41`；四书卡片齐全 |
| 凭据边界 | 默认 `admin / Admin@123456` → 401；云端管理员密码 → 200（role=admin）；`demo` → 200（role=user） |
| 权限边界 | 管理员 `/api/admin/nodes` → 200（total=398）；普通读者访问 → 403；未登录 `/api/graph` → 401 |
| 本地图谱问答 | “贾宝玉的父亲是谁？” → `source=local`、`intent=relation`，答案含 **贾政**，热实例约 0.5 秒（冷启动时含唤醒时间） |
| DeepSeek 增强 | “为什么经典作品总能跨越时代打动读者？” → `source=deepseek`、`intent=deepseek`，长答约 1200 字、约 6 秒（每次生成略有波动）；refs 含“DeepSeek 增强生成 · 基于本地知识库上下文”与“本地知识库 · 未命中” |
| 图谱 | 贾宝玉一阶：25 节点 / 56 边；全库：398 节点 / 791 边；未登录 401 |
| 词云 | 四书四图：红楼梦 100、三国演义 100、水浒传 100、西游记 33（按上限展示；西游总节点 33） |
| 数据大屏 | 四指标 794/398/791/41；regions=8、jobs=7、role_heat=14；近期问答包含刚发生的提问；`updated_at` 为北京时间 |
| 历史 | 管理员 `/api/qa/history` 记录刚刚公网验收产生的问答，与大屏“最近提问”一致 |

> 说明：渲染免费实例可能已休眠；如果恰好处于休眠态，`/api/health` 首个请求可能等待 30–60 秒，`deploy_verify.py` 默认给 150 秒超时，仍可按 `run/deploy.out.txt` 记录复核。

### 5.2 公网真实浏览器验收：12 / 12，异常 0

脚本：`scripts/cloud_browser_check.js`；输出：`run/cloud_browser.out.txt`；截图：`docs/screenshots/cloud/`。通过本机代理以真实 Chrome（headless）访问公网域名，桌面 1440×1000 + 手机 390×844 / 2×，使用云端管理员密码经登录表单登录。结果：

- 公网登录页标题“登录 · 墨韵”；**只展示“读者 · demo”一键入口，不显示管理员一键按钮或本机默认密码**，说明为“云端演示环境 · HTTPS”；管理员用云端独立密码表单登录成功（顶部昵称“墨韵主人”）；首页 4 张书卡。
- 问答页：DeepSeek 回答经前端 Markdown 渲染，`source=DeepSeek 大模型`，正文约 1200 字符（每次生成措辞不同）；回答来源、追问、历史正常。
- 图谱：四书全图 398 人 / 791 条关系，4 个图例；渲染成功。
- 词云：4 张 canvas 词云；大屏：四项指标 `794 条 | 398 位 | 791 条 | 41 人`，5 张 ECharts canvas。
- 手机视口：首页、问答页、大屏均 `scrollWidth=390` 无横向溢出；手机端“贾宝玉的父亲是谁？”→ 回答含 **贾政**。
- 网络 / 控制台：0 error、0 pageerror、0 requestfailed、0 非预期 HTTP≥400。

公网截图清单（均在 `docs/screenshots/cloud/`）：

| 文件 | 内容 |
| --- | --- |
| `01-login.png` | 公网登录页（仅“读者 · demo”一键入口，无管理员默认凭据） |
| `02-home.png` | 登录后首页（管理员） |
| `03-qa-deepseek.png` | 公网 DeepSeek 增强问答（“大模型回答 / DeepSeek 大模型”） |
| `04-graph.png` | 公网全库图谱 |
| `05-wordcloud.png` | 公网人物词云（整页） |
| `06-dashboard.png` | 公网数据大屏（更新时间为北京时间、近期问答“刚刚”；整页） |
| `07-mobile-login.png` ~ `10-mobile-dashboard.png` | 手机视口登录 / 首页 / 问答 / 大屏 |

> 截图中的大屏“最近提问”为验收时真实写入的演示问答；重新部署或重新验收都会改变该时间与条数，属于正常业务数据。

### 5.3 回归与补充验证

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| 云端模式进程内回归 `scripts/cloud_smoke.py`（时区修复后重跑） | **17 / 17** | `run/cloud_smoke.out.txt` |
| 本机 API 回归 `scripts/api_smoke.py`（隔离 8011 端口，时区修复后重跑） | **54 / 54** | `run/api_smoke.out.txt` |
| 本机浏览器交互 58 / 58、杂项与移动端 24 / 24 | 通过 | `run/interactions.out.txt`、`run/misc.out.txt` |
| 本机截图 26 张（桌面 16 + 手机 10） | 生成成功，问题 0 | `run/capture.out.txt`、`docs/screenshots/` |
| 公网部署验收（API） | **25 / 25** | `run/deploy.out.txt` |
| 公网真实浏览器验收 | **12 / 12**，异常 0 | `run/cloud_browser.out.txt`、`docs/screenshots/cloud/` |
| 公网登录页凭据边界（修复后） | 12/12 中包含：公网无管理员一键入口、无默认密码提示，仅读者 demo 一键；云管理员表单登录成功 | `run/cloud_browser.out.txt`、`01-login.png`、`07-mobile-login.png` |
| 静态资源缓存（`ade30e7`） | 入口与 JS/CSS 返回 no-cache，图片保留短缓存；重部署后公网实测 `index_cc=no-cache`、`js_cc=no-cache`；用户实际浏览器刷新显示修复后的登录页 | `run/redeploy_final_poll.out.txt` |
| 云端时区 | health 时间与北京时间偏差 1–2 秒；大屏显示北京时间、最近提问“刚刚” | `run/redeploy_poll.out.txt`、`docs/screenshots/cloud/06-dashboard.png` |

---

## 6. 免费层行为与维护

### 6.1 你必须知道的 Render Free 限制

1. **休眠**：15 分钟无请求自动休眠；下一次访问冷启动约 30–60 秒（Render 页面提示 “requests by 50 seconds or more”）。如果你把链接发给同学，第一次打开慢是正常现象，稍等即可。
2. **临时磁盘**：Render Free 不提供持久磁盘。**重新部署、手动重启、休眠后重建实例时，SQLite 数据库会回到首次启动 seed 状态**：
   - 保留：398 位人物、791 条关系、41 个演示账号、四书热度的种子值；
   - 重置：新注册用户、问答历史、后台修改、新增的问答需求与登录记录、管理员在线改过的密码（回到 Render Secret 中的密码）。
   当前线上仅有用于验收的 2 条问答记录，属于演示数据。
3. **不保证 100% 在线 / SLA**；如用于正式展示或长期保存数据，建议升级 Render 付费 Persistent Disk，或迁移到带持久存储的托管（PythonAnywhere 等），并配置自定义域名与自动备份。
4. 公网演示账号 `demo / Demo@123456` 公开，任何人可操作读者功能（可提问、可改演示账号资料 / 密码）；管理员密码仅交付给你。**不要**使用真实个人资料。

### 6.2 更新线上版本

1. 本地修改、测试：`python -m py_compile ...`、`python scripts/cloud_smoke.py`，必要时 `python scripts/api_smoke.py ...` 与浏览器回归。
2. `git add` → `git commit` → 推送 `main`。**本机**若 GitHub 直连超时，可走本地代理：`git -c http.proxy=http://127.0.0.1:7897 -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`（本机已验证）。注意 `.gitignore` 与密钥仍不得入库。
3. Render Blueprint 会检测到 `main` 的新提交并自动构建（约 40 秒）；在 Render → `moyun-classics` → Deploys 查看状态，或轮询 `/api/health`。
4. 部署完成后重跑 `python scripts/deploy_verify.py`（需要本机 `run/cloud_admin_password.txt` 与管理密码一致；若线上改过管理员密码需先同步该文件或环境变量）和 `node scripts/cloud_browser_check.js`；把输出写入 `run/`。若改了线上数据模型或种子，记得最终清除探针记录。
5. 仅改 README / 文档也可推送，Render 会触发一次无意义的重部署并可能重置数据库；如不想重置数据，可先暂停自动部署再推送纯文档提交，或接受免费层的种子重置。

### 6.3 回滚 / 暂停 / 删除

- **回滚到旧提交**：Render 服务页 → Deploys → 选择上一成功部署 → Rollback；或在 GitHub revert 后推送。
- **暂停服务**：Render → `moyun-classics` → Settings → Suspend（暂停后公网不可访问；免费层仍会保留服务配置）。
- **删除公网实例**：Render 服务 Settings → Delete Web Service；本地项目与 GitHub 仓库不受影响。请同时考虑吊销/轮换曾用于部署的 DeepSeek Key 与管理员密码。
- 若在 Render 中修改 Secret（轮换管理员密码 / DeepSeek Key / 限额）：保存后需 **Manual Deploy** 或触发重部署；由于 SQLite 会被重建，修改 `MOYUN_ADMIN_PASSWORD` 后新实例首次建库即使用新密码。

### 6.4 凭据轮换建议

- DeepSeek Key 已在本机用户环境变量与 Render Secret 两处使用；若 Key 被泄露或截图暴露，请到 DeepSeek 开放平台吊销旧 Key 并更新本机 + Render Secret。
- 管理员密码可在个人中心 → 修改密码中更新（在线库哈希立即生效；本机文件随后失效）；或在 Render 改 `MOYUN_ADMIN_PASSWORD` 后重部署重置。若该密码曾出现在聊天、日志或截图中，建议轮换。
- 公网仓库只含源码、演示数据与静态素材；不含数据库、`run/`、真实密钥。

---

## 7. 复核入口

- 线上：<https://moyun-classics.onrender.com>（体验读者 `demo / Demo@123456`；管理员凭交付密码）
- Render 控制台：<https://dashboard.render.com/web/srv-dcnqpt4ipgvc73ddsqeg>
- Blueprint：<https://dashboard.render.com/blueprint/exs-dcnqpnkipgvc73ddsdp0>
- 仓库：<https://github.com/Confident-and-optimistic/moyun-classics>
- 本机验收日志：`run/deploy.out.txt`、`run/cloud_browser.out.txt`、`run/redeploy_poll.out.txt`、`run/cloud_smoke.out.txt`
- 架构与后端说明：[`ARCHITECTURE.md`](ARCHITECTURE.md)
- 本机使用说明：[`../README.md`](../README.md)
