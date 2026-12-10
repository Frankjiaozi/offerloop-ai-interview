# CODE_MAP — 改什么去哪个文件

> 版本：V1.0 框架版（假数据）
> 依据：工作区 `02 设计说明书.docx`（SDD-AI-INTERVIEW-2026-01，V1.0）。
> 本轮范围：不接真实模型，用固定假数据跑通“选岗 → 3 题 → 报告”。
> 与说明书的已知差异见 `GAPS.md`；待办分工见 `TODO.md`。

## 1. 快速启动

```cmd
cmd /k "cd /d D:\projects\ai-interview && call env.cmd && cd server && .venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000"
```

```cmd
cmd /k "cd /d D:\projects\ai-interview && call env.cmd && cd web && npm run dev"
```

- 前端：<http://127.0.0.1:5173/>
- OpenAPI：<http://127.0.0.1:8000/docs>
- 健康检查：<http://127.0.0.1:8000/api/health>
- 构建：`cd web && npm run build`

## 2. 后端文件地图

| 文件 | 职责 | 什么时候改 |
|---|---|---|
| `server/main.py` | 兼容入口，导出 `app` | 一般不动；兼容 `uvicorn main:app` |
| `server/app/main.py` | 创建 FastAPI、CORS、错误处理注册、路由注册、health | 加中间件、加路由、改 CORS/异常策略 |
| `server/app/core/errors.py` | 统一错误包 `{"code": 4xxxx, "message": "..."}` | 改错误码规则/校验错误文案 |
| `server/app/api/posts.py` | `GET /api/posts` | 岗位列表字段变化 |
| `server/app/api/sessions.py` | 创建会话、提交回答、结束面试 | 改请求体、状态码、接口路径 |
| `server/app/api/reports.py` | `GET /api/sessions/{id}/report` | 报告接口字段/权限变化 |
| `server/app/services/interview_service.py` | 编排：创建会话、答题推进、结束、取报告 | 改业务流程、状态机、校验规则 |
| `server/app/ai/fake_ai.py` | 岗位、题库（3 题/岗）、5 维报告、固定文案 | 改假数据/题目/评分；未来替换真实 AI |
| `server/app/store/memory.py` | 进程内会话存储（含锁） | 换 SQLite/Redis 时替换实现 |
| `server/app/__init__.py` | 应用版本 `0.2.0` | 发版时改版本 |
| `server/.env.example` | 环境变量样例，Key 只用 `sk-xxxx` | 新增配置项时同步 |

### 后端分层

```text
app/api        HTTP 路由 + Pydantic 请求模型 + 异常转 HTTP
app/services   面试编排 / 状态机 / 报告触发
app/ai         固定题库、5 维评分、假报告（未来 LLM/RAG）
app/store      会话存储（当前内存，文档目标 SQLite）
app/core       统一错误包
```

### 已实现的契约

- 错误统一：`{"code": 40400, "message": "session not found: ..."}`。
- 状态：`ongoing` → `finished`；第 3 次 answer 自动 finished，finish 幂等返回 `report_id`。
- 报告：5 维加权（tech/depth/logic/comm/match），总分 78.5，含 highlights/weaknesses/suggestions/qa/coverage。
- 请求：创建 `{post_id, mode}`；答题 `{content, mode, duration_ms}`。

## 3. 前端文件地图

| 文件 | 职责 | 什么时候改 |
|---|---|---|
| `web/src/api.js` | 唯一 Axios 实例、统一错误、6 个 API、会话 sessionStorage | 改接口地址、增加 API、改错误提示 |
| `web/src/views/HomeView.vue` | `/` 岗位选择页 | 改岗位卡片、选岗交互 |
| `web/src/views/InterviewView.vue` | `/interview/:id` 对话页，3 题推进 | 改答题交互、进度、结束逻辑 |
| `web/src/views/ReportView.vue` | `/report/:id` 报告页，5 维/雷达/建议/逐题 | 改报告布局、维度、回顾 |
| `web/src/components/ScoreRadar.vue` | ECharts 五维雷达图 | 改图表样式/维度 |
| `web/src/router/index.js` | 三个路由 | 加页面路由 |
| `web/src/main.js` | Element Plus 按需注册与样式 | 新增 Element Plus 组件时补注册 |
| `web/src/App.vue` | 全局头部、RouterView、免责声明页脚 | 改全局导航/品牌/合规文案 |
| `web/src/style.css` | 全局布局与页面通用样式 | 改页面间距、卡片、响应式 |
| `web/vite.config.js` | 5173 端口、`/api` 代理到 8000 | 改端口/代理目标 |
| `web/README.md` | 前端启动说明 | 前端使用方式变化 |

### 前端数据流

```text
HomeView
  └─ listPosts() → 选岗
  └─ createSession(postId, 'text') → saveSession({...session, current_question: first_question})
  └─ /interview/:id

InterviewView
  └─ loadSession() → current_question
  └─ submitAnswer(id, {content, mode, duration_ms}) → progress/next_question/finished
  └─ 第 3 题 finished=true → finishSession() → report_id
  └─ /report/:id

ReportView
  └─ getReport(id) → 5 维雷达 + 亮点/不足 + 建议 + qa + coverage
```

> `sessionStorage` 只保存当前面试会话（key：`ai-interview:session`）；刷新对话页可恢复，报告页通过 ID 重新请求后端。

## 4. API 契约（与说明书对齐）

| 方法 | 路径 | 请求体 | 关键返回 |
|---|---|---|---|
| GET | `/api/health` | — | `status, llm_ok, rag_ok, mode` |
| GET | `/api/posts` | — | `items[{id,name,desc,level,duration_min,question_count,tags}]` |
| POST | `/api/sessions` | `{"post_id":"backend","mode":"text"}` | `session_id, post, status, first_question` |
| POST | `/api/sessions/{id}/answer` | `{"content":"...","mode":"text","duration_ms":30000}` | `is_followup, next_question, progress{asked,total}, finished` |
| POST | `/api/sessions/{id}/finish` | — | `{"report_id":"sess-...","status":"finished"}` |
| GET | `/api/sessions/{id}/report` | — | `total_score, dimensions[5], highlights, weaknesses, suggestions, qa, coverage` |

错误：404/409/422 均返回 `{"code": 4xxxx, "message": "..."}`；未结束取报告 → 409。

## 5. 常见修改配方

### 加一个岗位

1. `server/app/ai/fake_ai.py`：在 `POSTS` 增加 `id/name/desc/level/duration_min/question_count/tags`。
2. 同文件 `QUESTION_BANK` 增加题目（含 `question/key_points/followups`）。
3. 前端无需改，首页自动出现新卡片。

### 改题目/报告文案

只改 `server/app/ai/fake_ai.py`。这是当前唯一假数据源。

### 接真实模型

1. 新增 `server/app/ai/llm.py`，读取 `server/.env` 的 `LLM_API_KEY`（样例仅 `sk-xxxx`）。
2. 保持 `get_questions` / `build_report` 的返回结构，替换 `fake_ai`。
3. 在 `server/app/services/interview_service.py` 切换到新实现。
4. 前端无需改动。

### 换持久化

1. 改写 `server/app/store/memory.py`，保留 `create/get/update/count`。
2. 按说明书建 `session` / `turn` 两张表，字段见 `GAPS.md`。
3. `services` 与 `api` 不用改。

### 加页面/组件

1. `web/src/views/` 新建页面。
2. `web/src/router/index.js` 加路由。
3. 新 Element Plus 组件在 `web/src/main.js` 注册并引入对应 `style/css`。
4. 通用布局放 `web/src/style.css`；图表组件参考 `ScoreRadar.vue`。

### 改后端地址

- 开发默认走 Vite 代理（`/api` → `127.0.0.1:8000`）。
- 分离部署时设置 `VITE_API_BASE_URL`，`web/src/api.js` 会自动使用。

## 6. 验证入口

- 后端全链路：posts → sessions → 3 次 answer → finish → report。
- 前端构建：`cd web && npm run build`。
- 路由回退：`/`、`/interview/demo`、`/report/demo` 均返回 200 HTML。
- 浏览器级点击验证：当前 DSH 沙箱会阻止 Edge 子进程（mojo/cache ACL），需在普通 Windows 终端或 full access 下补测；见 `GAPS.md`。
- 与说明书仍存在的差异：SQLite、data/posts JSON、5~8 题、追问、语音、静态托管等，见 `GAPS.md`。
