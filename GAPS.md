# GAPS — 框架完成后仍缺的项

> 依据：`02 设计说明书.docx` V1.0（SDD-AI-INTERVIEW-2026-01）。
> 基线：V1.0 框架版，假数据链路已打通。
> 结论：可演示“选岗 → 3 题 → 5 维报告”，但未达到说明书中的完整 20 分钟产品形态。

## 0. 验收状态

| 项 | 状态 | 说明 |
|---|---|---|
| 6 个后端接口 | ✅ | health + posts + 创建/答题/结束 + report |
| 请求/响应契约对齐 | ✅ | `post_id/mode`、`content/mode/duration_ms`、`finished`、`report_id` |
| 统一错误包 | ✅ | `{"code": 4xxxx, "message": "..."}` |
| 5 维加权报告 + 雷达图 | ✅ | tech/depth/logic/comm/match，总分 78.5 |
| 免责声明 | ✅ | 全局页脚固定展示 |
| 前端三路由 + 构建 | ✅ | `/`、`/interview/:id`、`/report/:id`；构建成功 |
| 假数据完整链路 | ✅ | 通过 Vite 代理跑通 |
| 浏览器真实点击链路 | ⚠️ 未执行 | DSH 沙箱阻止 Edge 子进程（mojo/cache ACL），需普通终端或 full access 补测 |
| SQLite / 5~8 题 / 追问 / 语音 | ❌ 未实现 | 见下文 |
| 单端口静态托管 | ❌ 未实现 | 当前 Vite dev + 代理 |

## 1. 内容（Content）

| 缺口 | 现状 | 影响 | 位置 |
|---|---|---|---|
| 题量不足 | 每岗固定 3 题；说明书要求 5~8 题 | 演示时长短，无法覆盖 20 分钟 | `server/app/ai/fake_ai.py` |
| 题库未落文件 | 硬编码在 Python；说明书要求 `data/posts/<post_id>.json` | 运营改题需改代码 | `data/posts/`（待建） |
| 题目字段不完整 | 已有 category/difficulty/topic/key_points/followups/reference_answer，但未用于评分/追问 | 内容存在但业务未消费 | `fake_ai.py` |
| 岗位过少 | 3 个岗位 | 覆盖面不足 | `fake_ai.py` |
| 报告文案固定 | 亮点/不足/建议不随回答变化 | 可信度有限 | `fake_ai.py` |
| 无知识库 | `data/knowledge/` 为空 | 无法做 RAG 引用 | `data/knowledge/` |
| 无历史记录 | 首页无历史面试 | 无法回看/对比 | `web/src/views/HomeView.vue` |
| 设计说明书未入库 | 文档在根目录，未纳入 `docs/` 版本管理 | 后续契约可能漂移 | `docs/` |

## 2. 交互（Interaction）

| 缺口 | 现状 | 影响 | 位置 |
|---|---|---|---|
| 无语音输入 | 只有文字 textarea | 不符合说明书 Web Speech API 方案 | `web/src/views/InterviewView.vue` |
| 无语音播报 | 无 speechSynthesis | 演示效果打折 | 待建 `AnswerInput.vue` |
| 无 `AnswerInput` 组件 | 输入逻辑内联在对话页 | 复用和降级处理困难 | `web/src/components/` |
| 无“演示模式”入口 | 首页只有岗位选择 | 断网/模型故障时无兜底演示 | `HomeView.vue` |
| 刷新依赖 sessionStorage | 无 `GET /api/sessions/{id}` | 换标签/清缓存后无法恢复 | `web/src/api.js` |
| 无离开确认/已答回顾 | 只能向前答题 | 误操作成本高 | `InterviewView.vue` |
| 无 1366×768 走查 | 只有响应式断点 | 答辩现场可能横向滚动 | `web/src/style.css` |
| 无错误重试/骨架屏 | 页面内 `el-alert` | 弱网体验一般 | 三个 View |
| 无报告打印/导出 | 仅页面展示 | 无法分享存档 | `ReportView.vue` |

## 3. AI（AI）

| 缺口 | 现状 | 影响 | 位置 |
|---|---|---|---|
| 未接真实模型 | `AI_MODE=fake`，全部固定 | 不能理解回答 | `server/app/ai/fake_ai.py` |
| 无追问 | `is_followup` 恒 false | 不符合说明书追问决策流程 | `interview_service.py` |
| 评分与回答无关 | 5 维分数固定 82/75/80/72/83 | 报告不反映真实表现 | `fake_ai.py` |
| 无四类 AI 调用 | 出题改写/追问/单题评分/报告生成均未接 | AI 能力层为空壳 | `server/app/ai/` |
| 无 Prompt 模板 | 无 `app/ai/prompts/` | 无法迭代/回归 | `server/app/ai/prompts/`（待建） |
| 无超时/重试/降级 | 无 LLM 调用 | 接入后可能超时/限流 | `server/app/ai/llm.py`（待建） |
| 无 RAG | 无 embedding/FAISS | 无法引用知识库 | `server/app/services/rag.py`（待建） |
| 无内容安全 | 无过滤 | 合规风险 | `server/app/ai/` |

## 4. 工程（Engineering）

| 缺口 | 现状 | 影响 | 位置 |
|---|---|---|---|
| 会话存内存 | 进程重启即丢；说明书要求 SQLite | 不能多实例/审计/恢复 | `server/app/store/memory.py` |
| 无 `session/turn` 表 | 只有内存 dict | 与说明书 4.2 不一致 | `server/app/store/` |
| 无 `GET /api/sessions/{id}` | 无法按 ID 拉取会话 | 刷新恢复不完整 | `server/app/api/sessions.py` |
| 无数据库迁移 | 无 schema/迁移脚本 | 后续改表风险 | `server/app/store/` |
| 无后端测试 | 仅手工 curl | 回归无保障 | `server/tests/`（待建） |
| 无前端测试/E2E | 仅构建 + 路由 HTTP | 点击链路未自动化 | `web/` |
| 无 CI | 无流水线 | 合并无门禁 | 仓库根目录 |
| 无 lint/format | 无 ESLint/Prettier/Ruff | 风格不统一 | `web/`、`server/` |
| 无 TypeScript | 纯 JS | 字段错误运行期才暴露 | `web/src/` |
| 无单端口托管 | Vite dev 5173 + 代理；说明书要求 8000 托管静态资源 | 答辩需两个进程 | `web/vite.config.js`、`server/app/main.py` |
| 无鉴权/限流 | 知道 session id 即可读报告 | 隐私/滥用风险 | `server/app/api/` |
| 无日志/request id | uvicorn 默认日志 | 无法追踪链路 | `server/app/main.py` |
| 浏览器 E2E 受阻 | Edge 在 DSH 沙箱启动失败 | UI 点击未实测 | 验证环境 |

## 5. 建议优先级

### P0（下一轮必须）

1. SQLite 持久化 + `GET /api/sessions/{id}`，对齐说明书 4.2。
2. 题库迁到 `data/posts/*.json`，每岗扩到 5~8 题。
3. 后端 pytest 覆盖 6 接口、状态机、409/422。
4. 在普通 Windows 终端补跑浏览器 E2E（选岗→3 题→报告）。

### P1（可用性）

1. 追问判定（规则兜底 + 固定 followups），先不接模型。
2. 单题评分改为基于 key_points 命中率，报告数字随回答变化。
3. `AnswerInput` + 语音输入/播报 + 降级。
4. 单端口静态托管（`server/app/static` + SPA 回退）。

### P2（产品化）

1. 真实 LLM、Prompt 模板、RAG、超时/重试/降级。
2. 鉴权、限流、审计、内容安全。
3. CI、lint、TypeScript、部署方案。
4. 历史记录、报告导出、演示模式。
