# TODO — V1.0 框架版之后

> 依据：`02 设计说明书.docx` V1.0。
> 状态：`[x]` 已完成；`[ ]` 待办。
> 分工：A 前端/交互、B 后端/数据、C AI/内容、D 工程/测试/交付。

## 已完成（框架基线）

- [x] 后端 `app/` 分层：`main.py`、`api/`、`services/`、`ai/`、`store/`、`core/errors.py`。
- [x] 6 个接口：health、posts、create、answer、finish、report。
- [x] 请求契约对齐：`post_id/mode`、`content/mode/duration_ms`。
- [x] 状态：`ongoing` → 第 3 题 `finished`；finish 返回 `report_id`。
- [x] 统一错误包：`{"code": 4xxxx, "message": "..."}`。
- [x] 5 维加权报告：tech/depth/logic/comm/match，总分 78.5。
- [x] 前端 3 路由：`/`、`/interview/:id`、`/report/:id`。
- [x] 统一 API：`web/src/api.js`。
- [x] ECharts 五维雷达：`web/src/components/ScoreRadar.vue`。
- [x] 页脚免责声明；`.env.example` 仅 `sk-xxxx`。
- [x] 假数据链路：选岗 → 3 题 → finish → 报告。

## A. 前端 / 交互

- [ ] `AnswerInput` 公共组件（文字/语音切换、提交、录音状态）：`web/src/components/AnswerInput.vue`。
- [ ] Web Speech API 录音转写 + `speechSynthesis` 播报，按说明书做兼容/拒绝降级：`AnswerInput.vue`。
- [ ] 语音按钮在不支持浏览器隐藏并提示：`web/src/views/InterviewView.vue`。
- [ ] 岗位选择页历史记录与“演示模式”入口：`web/src/views/HomeView.vue`。
- [ ] 对话页离开确认、已答回顾、重试：`InterviewView.vue`。
- [ ] 1366×768 / 1920×1080 走查，确保无横向滚动：`web/src/style.css`。
- [ ] 报告页加载失败重试、打印/导出：`ReportView.vue`。
- [ ] 路由 404 兜底页：`web/src/router/index.js`。
- [ ] 评估用 Pinia 管理当前会话，替换分散的 sessionStorage 调用：`web/src/stores/interview.js`。

## B. 后端 / 数据

- [ ] SQLite 两张表 `session` / `turn`，字段按说明书 4.2：`server/app/store/sqlite.py`。
- [ ] 会话从 SQLite 读取，支持刷新恢复：新增 `GET /api/sessions/{id}`：`server/app/api/sessions.py`。
- [ ] 题库迁到 `data/posts/<post_id>.json`，每岗 5~8 题：`data/posts/`、`server/app/ai/loader.py`。
- [ ] 题量/时长上限判定（当前固定 3 题）：`server/app/services/interview_service.py`。
- [ ] 统一 Pydantic 请求/响应模型：`server/app/models/`（当前在路由文件中）。
- [ ] 报告字段稳定化 + OpenAPI 示例：`server/app/api/reports.py`。
- [ ] 错误码表（400xx/404xx/409xx/422xx）：`server/app/core/errors.py`。
- [ ] 请求日志/request id：`server/app/main.py`。

## C. AI / 内容

- [ ] 题库扩充：每岗 5~8 题，补 `key_points/followups/reference_answer`：`server/app/ai/fake_ai.py` 或 `data/posts/`。
- [ ] 追问判定（规则兜底 + 模型判定）：`server/app/services/interview_service.py`、`server/app/ai/llm.py`。
- [ ] 单题评分：基于 key_points 命中率给四维分：`server/app/services/evaluator.py`。
- [ ] 报告生成：统计量由程序计算，模型只写文案：`server/app/services/evaluator.py`。
- [ ] LLM 统一客户端：8s 超时、重试 1 次、失败降级：`server/app/ai/llm.py`。
- [ ] Prompt 模板 Markdown：`server/app/ai/prompts/`。
- [ ] 知识库/RAG（300~500 字切片、重叠 50、Top-3）：`server/app/services/rag.py`。
- [ ] 安全：Key 只在服务端、内容过滤、不保存原始录音。

## D. 工程 / 测试 / 交付

- [ ] 后端 pytest：6 接口正常/异常 + 状态机 + 3 题上限：`server/tests/`。
- [ ] 前端构建门禁与路由冒烟：`web/`、CI。
- [ ] 浏览器 E2E（选岗→3 题→报告）：当前 DSH 沙箱阻止 Edge，需普通终端或 full access。
- [ ] 单端口部署：前端构建到 `server/app/static`，FastAPI 托管静态资源与 SPA 回退：`web/vite.config.js`、`server/app/main.py`。
- [ ] ESLint/Prettier + Ruff/mypy：`web/`、`server/pyproject.toml`。
- [ ] TypeScript 迁移：优先 `web/src/api.js`。
- [ ] 配置读取统一：`server/app/core/config.py`（当前仅 CORS 从 env 读取）。
- [ ] 鉴权/限流/请求体限制/日志脱敏。
- [x] 在 `SETUP.md` 顶部加框架文档指引，避免新人按旧“最小首页”操作。

## 建议里程碑

| 里程碑 | 范围 | 依赖 |
|---|---|---|
| M1 框架 | 当前假数据链路 + 契约对齐 | 已完成 |
| M2 可持久化 | B1 + B2 + B3 | 无 |
| M3 可评测 | C1 + C2 + C3 | M2 |
| M4 可演示 | A1 + A2 + A3 + D1 + D2 | M3 |
