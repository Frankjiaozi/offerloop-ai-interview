# OfferLoop 合作开发手册

> 本文档是项目唯一的团队合作规范入口。分工、时间计划、分支提交、契约变更和文件所有权统一维护在这里，不再单独建立 `team-workflow.md` 或 `team-division.md`。

## 分工速查

四个人先按下面的边界工作。成员姓名可以待团队确认，但主责范围、文件和评审责任不能含糊。一个文件只能有一名主负责人，其他人需要修改时先找负责人评审。

### A：产品前端与语音

一句话职责：负责用户直接看到和操作的页面，以及完整的录音、转写和语音错误处理链路。

主责文件：

- 页面：`src/app/layout.tsx`、`src/app/page.tsx`、`src/app/interview/**`、`src/app/settings/page.tsx`。
- 组件：`src/components/app-shell.tsx`、`src/components/interview/**`、`src/components/speech-settings-panel.tsx`、`src/components/settings/model-settings-panel.tsx`、`src/components/ui/**`。
- 前端基础与 API：`src/lib/api/**`、`src/lib/audio-wav.ts`、`src/lib/microphone.ts`。
- 仪表盘：`src/server/dashboard/service.ts`、`src/contracts/dashboard.ts`、`src/app/api/dashboard/route.ts`。
- 语音：`src/app/api/speech/**`、`src/server/speech/**`、`src/contracts/speech.ts`、`src/server/openapi/paths/speech.ts`。
- 样式：`src/app/styles/interview.css`、`src/app/styles/print.css`、`src/app/globals.css` 的共享设计规则。
- 测试：`tests/ui.test.tsx`、`tests/speech.test.ts`、`tests/e2e/interview-flow.spec.ts`。

不负责：面试状态机、回答锁、结束锁、数据库迁移、RAG、AI 评分、报告业务、CI 和 Docker 的最终决策。

### B：面试与工程平台

一句话职责：负责面试能否正确运行、数据能否可靠保存，以及工程能否构建和交付。

主责文件：

- 面试服务端：`src/server/interview/**`、`src/app/api/interviews/**`。
- 数据库与数据访问：`src/server/db/**`、`src/server/repositories/session-repository.ts`、`src/server/repositories/role-repository.ts`、`src/server/repositories/question-repository.ts`。
- 岗位与题库：`src/server/seed.ts`、`src/server/seed-data/**`、`src/app/api/roles/route.ts`。
- 公共后端：`src/server/http.ts`、`src/server/errors.ts`、`src/app/api/health/route.ts`。
- 契约与 OpenAPI：`src/contracts/common.ts`、`src/contracts/interview.ts`、`src/contracts/role.ts`、`src/server/openapi/document.ts`、`src/server/openapi/paths/interviews.ts`、`src/server/openapi/paths/platform.ts`、`src/app/api/openapi/route.ts`。
- 工程配置：`package.json`、`pnpm-lock.yaml`、`Dockerfile`、`docker-compose.yml`、`.github/workflows/ci.yml`。
- 测试：`tests/interview.test.ts`、`tests/db.test.ts`、`tests/contracts.test.ts`。

不负责：页面视觉、共享 UI、录音和语音转写、AI 提示词、RAG 排序、评分标准和报告页面。

### C：AI、RAG、报告与模型设置

一句话职责：负责岗位知识如何被检索、模型如何追问和评分，以及报告如何生成和展示。

主责文件：

- AI 与 RAG：`src/server/ai/**`、`src/server/rag/**`、`src/contracts/knowledge.ts`、`knowledge/*.md`。
- 报告：`src/server/repositories/report-repository.ts`、`src/app/report/[id]/page.tsx`、`src/components/report/**`、`src/app/api/interviews/[id]/report/route.ts`、`src/contracts/report.ts`、`src/app/styles/report.css`。
- 知识与检索页面：`src/app/knowledge/page.tsx`、`src/app/api/knowledge/search/route.ts`、`src/app/styles/knowledge.css`。
- 模型设置：`src/server/settings/service.ts`、`src/app/api/settings/**`、`src/contracts/settings.ts`。
- OpenAPI 路径：`src/server/openapi/paths/knowledge.ts`、`src/server/openapi/paths/report.ts`、`src/server/openapi/paths/settings.ts`。
- 测试：`tests/rag.test.ts`、`tests/report.test.ts`、`tests/llm-provider.test.ts`、`tests/settings.test.ts`。

不负责：回答锁、结束锁、数据库迁移、录音和阿里云语音、全局导航、共享 UI 和全局 CSS 的最终决策。

### D：历史页面、测试与交付证据

一句话职责：负责相对独立的历史页面，以及测试、截图、演示、Bug 记录和答辩证据。

主责文件：

- 历史页面：`src/app/history/page.tsx`。
- 端到端测试：`tests/e2e/**`。
- 过程记录：`docs/development-history.md`、`docs/demo-script.md`、`docs/product-requirements-and-roadmap.md`。
- 交付说明：`README.md` 中的操作说明。
- 交付证据：测试截图、Bug 清单、演示材料和贡献记录。

不负责：面试锁、数据库迁移、OpenAPI 核心结构、阿里云核心调用和凭证管理、AI/RAG/评分标准、依赖升级、CI、Docker、全局 UI 和共享组件。

协作硬规则：

- A 是所有页面视觉、共享组件和语音交互的最终负责人。
- B 是面试状态机、数据库、OpenAPI、CI 和容器运行的最终负责人。
- C 是 RAG、模型输入输出、五维评分、报告字段和知识来源展示的最终负责人。
- D 是测试证据、演示材料和历史页面的负责人，但涉及核心平台或 AI 的改动必须由对应 A/B/C 负责人评审。
- 修改 `src/contracts/**`、数据库结构、OpenAPI 或共享页面时，先找对应主负责人确认，再提交 PR。
- 每个人答辩时都要能指出自己负责的具体文件、提交记录、测试证据和实际功能。

详细职责、文件边界和验收证据见第 7 节。

---

## 1. 文档用途

本文档用于四人合作开发时统一以下内容：

- 当前项目架构和请求链路。
- 各目录、代码文件的职责。
- 共享契约的约束方式和修改原则。
- 文件所有权、共享文件规则和防冲突要求。
- 分支、提交、测试、评审和交付流程。
- 后续需要补充的成员分工、时间计划和任务矩阵模板。

相关文档：

- [架构说明](./architecture.md)
- [API 契约](./api-contract.md)
- [产品需求、功能责任与赛题追踪](./product-requirements-and-roadmap.md)
- [运行、配置与外部服务](./operations.md)
- [开发、测试与整改历史](./development-history.md)

本文档以 2026-12-11 当前工作区为准，包括面试间前端解耦改动。

---

## 2. 当前项目架构

### 2.1 总体结构

这是一个 Next.js 16 App Router 单体应用。页面、REST API、领域服务和数据访问层运行在同一个项目中：

```text
浏览器
  ├─ src/app/**/page.tsx             页面与交互
  ├─ src/components/**              业务组件与 UI 原语
  └─ src/lib/api/*.ts               前端领域 API 客户端
              │
              ▼
src/app/api/**/route.ts              REST 路由
              │
              ▼
src/server/**                        服务端领域层
  ├─ interview                       面试状态机、追问、报告编排
  ├─ dashboard                       成长面板聚合
  ├─ ai                              模型适配、追问、评分
  ├─ rag                             岗位知识检索
  ├─ speech                          浏览器录音、阿里云语音识别
  ├─ settings                        模型与语音配置
  └─ repositories                    SQL、事务、锁和行映射
              │
              ▼
Node.js 内置 SQLite + data/offerloop.db
```

共享契约横跨所有层：

```text
src/contracts/*.ts
  ├─ common / role / interview / report / knowledge
  ├─ dashboard / settings / speech
  ├─ 页面和后端共享 TypeScript 类型
  ├─ 前端请求校验和服务端响应校验
  ├─ API 路由输入校验
  ├─ Service 与 Repository 数据映射
  └─ 契约测试和 OpenAPI Schema
```

### 2.2 关键设计约束

- 页面不得直接读取数据库或拼装 SQL，只能调用 `/api/*`。
- API 路由只负责解析参数、调用 Service 和映射错误，不承载核心业务规则。
- 所有请求和响应字段以 `src/contracts/` 下的领域 Schema 为运行时真源，调用方直接导入对应领域文件。
- 数据访问统一经过 `src/server/repositories`。
- 面试回答必须先持久化，再生成追问或下一题。
- 模型只生成受约束的反馈文本，正式题目、题号和进度由服务端确定。
- AI 模块只接收已持久化的消息和检索片段，不直接推进会话状态。
- SQLite 使用迁移管理结构版本，首次请求时自动建库、播种和恢复过期处理锁。
- 模型调用失败时回退规则引擎，已保存回答不能丢失。
- 语音链路为：浏览器录音 -> 16 kHz WAV -> API -> 阿里云一句话识别 -> 文本回答。

### 2.3 核心业务流

#### 首页和成长面板

```text
首页
  -> /api/dashboard + /api/roles
  -> Dashboard Service
  -> Report / Session / Role Repository
  -> SQLite
```

#### 创建面试

```text
配置页
  -> /api/interviews
  -> Interview Service
  -> 按岗位和难度选题
  -> RAG 检索岗位知识
  -> 创建会话和开场消息
  -> SQLite
```

#### 提交回答

```text
面试间
  -> /api/interviews/{id}/answers
  -> 校验 clientMessageId 幂等
  -> 抢占回答处理锁
  -> 保存候选回答
  -> AI/规则生成追问或过渡语
  -> 按会话版本提交新进度和面试官消息
```

#### 生成报告

```text
面试间结束操作
  -> /api/interviews/{id}/finish
  -> 抢占结束处理锁
  -> 读取全部消息和 RAG 上下文
  -> AI 或规则引擎生成五维报告
  -> 同一事务提交会话分数和报告
```

#### 语音回答

```text
面试输入区
  -> 浏览器录音
  -> WAV 编码和降采样
  -> /api/speech/transcribe
  -> 阿里云 NLS
  -> 转写文本回到输入框
  -> 与文字回答走同一提交链路
```

---

## 3. 共享契约的约束原理

`src/contracts/` 是接口核心，但不是业务核心。领域 Schema 定义系统层与层之间的数据边界；真正的业务规则仍在 Service、AI/RAG 和 Repository 中。

当前契约同时具有三种约束力。

### 3.1 编译期约束

- 页面、API 客户端、路由、Service、Repository 和测试共同导入契约类型。
- 字段改名或类型变化后，调用方如果没有同步更新，`pnpm typecheck` 会失败。
- TypeScript 类型在运行时会被擦除，因此编译期约束不能代替真实网络数据校验。

### 3.2 运行时约束

- 服务端通过 `readJsonBody(request, schema)` 调用 Zod `schema.parse()`。
- 非法请求会转为统一的 `422 VALIDATION_ERROR`。
- 前端通过 `src/lib/api/client.ts` 中的 `schema.safeParse()` 校验响应。
- 后端响应不符合契约时，前端抛出 `CONTRACT_MISMATCH`，避免错误数据进入页面。
- Zod Object 默认会剥离未声明的额外字段；缺少必填字段或字段类型错误才会失败。

### 3.3 CI 流程约束

`.github/workflows/ci.yml` 执行：

```text
pnpm typecheck
pnpm test
pnpm build
```

契约破坏会在以下环节被发现：

- 类型检查发现调用方未同步。
- 契约或集成测试发现校验规则错误。
- 生产构建发现客户端或服务端代码无法编译。

### 3.4 仍然存在的可绕过点

- 页面绕过 `src/lib/api` 领域客户端直接 `fetch` 时，会绕过统一响应校验。
- 某些设置和语音路由先接收 `z.unknown()`，具体校验在 Service 内完成。
- SQLite JSON 字段和旧报告数据仍包含兼容归一化逻辑。
- OpenAPI 的 Schema 组件来自 Zod，但路径说明仍然手写，存在轻微漂移可能。

因此，当前契约属于“偏硬的可执行接口约束”，不是绝对不可绕过的安全边界。团队仍需通过代码所有权、评审和 CI 保持约束有效。

### 3.5 契约修改规则

1. 契约变更必须单独提交，不能混入大功能 PR。
2. 先修改 Schema 和类型，再补充契约测试。
3. 同步更新服务端输入校验、服务返回类型和前端 API 客户端。
4. 更新 `docs/api-contract.md` 和 OpenAPI。
5. 运行 `pnpm test:contracts`、相关模块测试、`pnpm typecheck` 和 `pnpm build`。
6. 契约文件由指定负责人统一合并，其他成员通过需求或 PR 参与。

---

## 4. 代码文件地图

### 4.1 App Router 页面

| 文件 | 作用 |
| --- | --- |
| `src/app/layout.tsx` | 根布局、页面元信息、全局样式和 Toast 容器 |
| `src/app/globals.css` | 设计令牌、布局、组件样式、动画和响应式规则 |
| `src/app/page.tsx` | 首页和成长面板 |
| `src/app/interview/new/page.tsx` | 面试配置页 |
| `src/app/interview/[id]/page.tsx` | 面试间编排页，只负责路由、组合和少量页面动作 |
| `src/app/report/[id]/page.tsx` | 五维能力报告和逐题复盘 |
| `src/app/history/page.tsx` | 面试历史列表 |
| `src/app/knowledge/page.tsx` | 岗位知识库检索页 |
| `src/app/settings/page.tsx` | 模型和语音设置页 |

### 4.2 REST API

| 文件 | 作用 |
| --- | --- |
| `src/app/api/health/route.ts` | 健康检查、数据库计数和模型模式 |
| `src/app/api/roles/route.ts` | 岗位列表 |
| `src/app/api/dashboard/route.ts` | 成长面板聚合数据 |
| `src/app/api/interviews/route.ts` | 查询最近会话和创建面试 |
| `src/app/api/interviews/[id]/route.ts` | 查询单个会话和消息流 |
| `src/app/api/interviews/[id]/answers/route.ts` | 提交回答并推进面试 |
| `src/app/api/interviews/[id]/finish/route.ts` | 结束面试并生成报告 |
| `src/app/api/interviews/[id]/report/route.ts` | 获取已生成报告 |
| `src/app/api/knowledge/search/route.ts` | 岗位 RAG 检索 |
| `src/app/api/openapi/route.ts` | OpenAPI 文档路由，仅返回聚合结果 |
| `src/server/openapi/document.ts` | 从共享 Schema 和领域路径片段构建 OpenAPI 3.1 文档 |
| `src/server/openapi/paths/interviews.ts` | 面试创建、读取、回答、结束路径 |
| `src/server/openapi/paths/report.ts` | 报告读取路径 |
| `src/server/openapi/paths/knowledge.ts` | 知识检索路径和请求 Schema |
| `src/server/openapi/paths/platform.ts` | 健康检查、岗位和 Dashboard 路径 |
| `src/server/openapi/paths/settings.ts` | 模型设置路径 |
| `src/server/openapi/paths/speech.ts` | 语音设置和转写路径 |
| `src/app/api/settings/route.ts` | 模型设置读取和保存 |
| `src/app/api/settings/test/route.ts` | 模型连接测试 |
| `src/app/api/speech/settings/route.ts` | 阿里云语音设置读取和保存 |
| `src/app/api/speech/settings/test/route.ts` | 阿里云语音配置测试 |
| `src/app/api/speech/transcribe/route.ts` | WAV 上传和语音转写 |

### 4.3 前端组件

| 文件 | 作用 |
| --- | --- |
| `src/components/app-shell.tsx` | 桌面侧栏、移动顶部导航和底部导航 |
| `src/components/role-icon.tsx` | 岗位图标映射 |
| `src/components/score-ring.tsx` | 圆形分数环 |
| `src/components/speech-settings-panel.tsx` | 阿里云语音配置面板 |
| `src/components/settings/model-settings-panel.tsx` | 模型配置表单、连接测试、保存和状态 |
| `src/components/report/report-overview.tsx` | 报告概览、综合分和完成信息 |
| `src/components/report/report-insights.tsx` | 五维能力、行动建议、亮点和改进 |
| `src/components/report/question-review-list.tsx` | 逐题复盘、知识来源和折叠交互 |
| `src/components/ui/badge.tsx` | Badge UI 原语 |
| `src/components/ui/button.tsx` | Button UI 原语 |

### 4.4 面试间组件

| 文件 | 作用 |
| --- | --- |
| `src/components/interview/use-interview-audio.ts` | 麦克风选择、录音、音量、WAV 编码、转写和资源释放 |
| `src/components/interview/interview-audio-controls.tsx` | 麦克风按钮、设备选择、录音状态和语音错误 |
| `src/components/interview/use-interview-session.ts` | 会话加载、倒计时、回答提交、幂等恢复和报告生成 |
| `src/components/interview/interview-message-list.tsx` | 消息流、自动滚动、追问标记和语音播报 |
| `src/components/interview/interview-composer.tsx` | 回答输入、录音控制、发送、错误提示和转写状态 |
| `src/components/interview/interview-sidebar.tsx` | 面试进度、问题预览、回答提示和结束入口 |
| `src/components/interview/finish-interview-dialog.tsx` | 结束确认和报告生成等待弹窗 |

### 4.5 共享契约和浏览器工具

| 文件 | 作用 |
| --- | --- |
| `src/contracts/common.ts` | 时间、枚举、维度键和通用错误契约 |
| `src/contracts/role.ts` | 岗位和题目契约 |
| `src/contracts/interview.ts` | 消息、会话和答题契约 |
| `src/contracts/knowledge.ts` | 知识片段和知识来源契约 |
| `src/contracts/report.ts` | 五维评分、逐题复盘和报告契约 |
| `src/contracts/dashboard.ts` | 成长面板契约 |
| `src/contracts/settings.ts` | 模型提供方设置契约 |
| `src/contracts/speech.ts` | 语音设置和转写契约 |
| `src/lib/api/client.ts` | fetch、二进制请求、统一错误和响应校验 |
| `src/lib/api/interview.ts` | Dashboard、岗位和面试接口 |
| `src/lib/api/knowledge.ts` | 知识检索接口 |
| `src/lib/api/settings.ts` | 模型设置接口 |
| `src/lib/api/speech.ts` | 语音设置和转写接口 |
| `src/lib/audio-wav.ts` | 音频块合并、降采样和 PCM WAV 编码 |
| `src/lib/microphone.ts` | 麦克风设备选择策略 |
| `src/lib/keyboard.ts` | 中文输入法组合态判断 |
| `src/lib/pending-answer.ts` | 回答幂等键保存和清理 |
| `src/lib/utils.ts` | className、数值、时长和通用格式化工具 |

### 4.6 服务端领域层

| 文件 | 作用 |
| --- | --- |
| `src/server/interview/operations/create.ts` | 选题、RAG 计划和会话创建 |
| `src/server/interview/operations/queries.ts` | 会话读取和列表 |
| `src/server/interview/operations/answer.ts` | 回答幂等、处理锁、追问和进度提交 |
| `src/server/interview/operations/finish.ts` | 并发结束、报告评估和报告读取 |
| `src/server/interview/operations/mappers.ts` | 会话映射、截止时间和开场消息 |
| `src/server/interview/operations/planner.ts` | 请求归一化、题目排序和风格选择 |
| `src/server/interview/types.ts` | 面试计划和服务端内部会话类型 |
| `src/server/dashboard/service.ts` | 成长面板数据聚合 |
| `src/server/http.ts` | JSON、查询参数、成功和错误响应封装 |
| `src/server/errors.ts` | 业务错误和未知错误归一化 |
| `src/server/seed.ts` | 岗位、题库和知识库幂等播种 |
| `src/server/seed-data/roles.ts` | 四岗位的静态种子数据 |
| `src/server/seed-data/questions.ts` | 40 道题库静态种子数据 |

### 4.7 AI 与 RAG

| 文件 | 作用 |
| --- | --- |
| `src/server/ai/provider.ts` | OpenAI-compatible 模型适配、协议、重试和 JSON 校验 |
| `src/server/ai/coach.ts` | 面试官追问、过渡和结束语生成 |
| `src/server/ai/evaluator.ts` | 逐题分组、五维评分和报告生成 |
| `src/server/rag/retriever.ts` | 岗位隔离的中文本地词法检索 |

### 4.8 数据层和 Repository

| 文件 | 作用 |
| --- | --- |
| `src/server/db/client.ts` | SQLite 连接、迁移和数据库单例 |
| `src/server/db/schema.ts` | 表结构和并发控制字段迁移 |
| `src/server/db/helpers.ts` | JSON 解析和同步事务封装 |
| `src/server/db/runtime.ts` | 运行时数据库初始化、播种和过期锁恢复 |
| `src/server/repositories/session-repository.ts` | 会话、消息、版本锁、回答锁和结束锁 |
| `src/server/repositories/report-repository.ts` | 报告读取、写入和旧数据兼容 |
| `src/server/repositories/role-repository.ts` | 岗位查询 |
| `src/server/repositories/question-repository.ts` | 岗位题库查询 |

### 4.9 设置和语音

| 文件 | 作用 |
| --- | --- |
| `src/server/settings/access.ts` | 本机访问限制 |
| `src/server/settings/env-file.ts` | `.env.local` 解析和原子写入 |
| `src/server/settings/service.ts` | 模型设置读取、保存和测试 |
| `src/server/speech/settings.ts` | 阿里云凭证读取、保存和脱敏 |
| `src/server/speech/aliyun.ts` | WAV 校验、Token 获取、一句话识别和错误映射 |

### 4.10 静态数据与知识库

| 文件 | 作用 |
| --- | --- |
| `src/server/seed-data/roles.ts` | 四个岗位的静态画像 |
| `src/server/seed-data/questions.ts` | 40 道岗位主问题 |
| `knowledge/java-backend.md` | Java 后端知识库 |
| `knowledge/web-frontend.md` | Web 前端知识库 |
| `knowledge/python-algorithm.md` | Python 算法知识库 |
| `knowledge/qa-engineer.md` | 测试工程师知识库 |

### 4.11 测试

| 文件 | 作用 |
| --- | --- |
| `tests/contracts.test.ts` | 契约默认值、输入校验和报告完整性 |
| `tests/openapi.test.ts` | OpenAPI 路径聚合和 Schema 来源验证 |
| `tests/db.test.ts` | 数据库迁移、事务和异步回调限制 |
| `tests/interview.test.ts` | 面试状态机、幂等、并发和锁恢复 |
| `tests/report.test.ts` | 报告持久化、并发结束、超时和来源 |
| `tests/rag.test.ts` | 岗位隔离、知识命中和零命中 |
| `tests/llm-provider.test.ts` | 兼容模型协议和结构化输出 |
| `tests/settings.test.ts` | 模型、语音设置和本机访问 |
| `tests/speech.test.ts` | WAV 编码、设备选择、路由和错误映射 |
| `tests/ui.test.tsx` | 基础组件、输入法、幂等键、消息流和输入区 |
| `tests/e2e/interview-flow.spec.ts` | 创建面试到生成报告的完整浏览器链路 |

### 4.12 工程配置

| 文件 | 作用 |
| --- | --- |
| `package.json` | 依赖、Node/pnpm 版本和开发测试脚本 |
| `pnpm-lock.yaml` | 依赖锁定 |
| `tsconfig.json` | TypeScript 配置和 `@/*` 别名 |
| `next.config.ts` | standalone 输出、typed routes 和开发来源限制 |
| `next-env.d.ts` | Next.js 生成类型声明 |
| `tailwind.config.ts` | Tailwind 内容和主题 |
| `postcss.config.js` | Tailwind 和 Autoprefixer |
| `vitest.config.mjs` | Vitest 配置 |
| `playwright.config.ts` | Playwright 配置 |
| `pnpm-workspace.yaml` | pnpm 构建许可 |
| `Dockerfile` | standalone 镜像 |
| `docker-compose.yml` | 容器运行和卷配置 |
| `.github/workflows/ci.yml` | 类型检查、测试和构建流水线 |
| `.env.example` | 环境变量模板 |

### 4.13 领域样式

| 文件 | 作用 |
| --- | --- |
| `src/app/globals.css` | Tailwind 指令、设计令牌、基础布局和共享组件样式 |
| `src/app/styles/interview.css` | 面试间、消息、输入、侧栏和面试响应式 |
| `src/app/styles/report.css` | 报告概览、五维条、逐题复盘和报告响应式 |
| `src/app/styles/knowledge.css` | 知识检索结果样式 |
| `src/app/styles/print.css` | 全站打印布局和隐藏规则，最后加载以保证层叠顺序 |

---

## 5. 文件所有权和防冲突规则

### 5.1 单写者原则

- 一个文件只能有一名主负责人。
- 其他成员通过契约、函数签名、Issue、PR 评论或评审参与。
- 不为减少冲突而把同一功能平均拆给多人；按稳定边界拆分。

### 5.2 共享文件负责人

| 共享范围 | 建议负责人 |
| --- | --- |
| `src/contracts/common.ts`、`interview.ts`、`role.ts`、`dashboard.ts` | B |
| `src/contracts/knowledge.ts`、`report.ts`、`settings.ts` | C |
| `src/contracts/speech.ts` | A |
| `src/lib/api/**`、共享页面、共享 UI、`globals.css`、`styles/interview.css`、`styles/print.css` | A |
| `src/server/interview/**`、数据库 | B |
| `src/server/openapi/document.ts`、platform/interviews 路径 | B |
| `src/server/ai/**`、`src/server/rag/**`、模型设置服务 | C |
| `src/server/openapi/paths/report.ts`、`knowledge.ts`、`styles/report.css`、`styles/knowledge.css` | C |
| `src/server/speech/**`、语音路由和语音前端 | A |
| `src/server/openapi/paths/speech.ts` | A |
| `package.json`、锁文件、Docker、CI、环境变量说明 | B |

### 5.3 高频冲突热点

- `src/contracts/interview.ts`、`report.ts`：会话和报告字段变化最集中。
- `src/lib/api/client.ts`：前端全部 HTTP 请求的公共汇合点。
- `src/server/openapi/document.ts` 和领域路径片段：接口变化集中反映处。
- `src/server/interview/operations/answer.ts`：回答状态机、锁和幂等核心。
- `src/server/interview/operations/finish.ts`：结束锁和报告事务核心。
- `src/server/repositories/session-repository.ts`：会话 SQL 和并发锁实现。
- `src/server/speech/aliyun.ts`：外部语音服务适配。
- `src/app/globals.css`：设计令牌和通用布局仍然共享。
- `package.json`、`pnpm-lock.yaml`：依赖变更冲突。

### 5.4 共享文件修改流程

1. 先确认目标文件的主负责人。
2. 在任务或 PR 中说明为什么必须修改共享文件。
3. 接口变更先合契约，再合实现和调用方。
4. 不顺手格式化整个文件，不做无关重构。
5. 共享文件改动必须由主负责人或指定备份人评审。

---

## 6. 合作开发流程

### 6.1 分支

- `main` 始终保持可运行。
- 每个任务使用短生命周期分支。
- 分支命名使用 `feat/<模块>-<简述>` 或 `fix/<问题>`。
- 示例：`feat/interview-answer-guard`、`fix/speech-timeout`、`docs/team-collaboration`。

### 6.2 提交

- 使用 `feat(interview): ...`、`fix(rag): ...`、`docs(api): ...`。
- 一个提交只表达一件事。
- 不提交 `.env.local`、数据库文件、构建产物、测试产物和密钥。

### 6.3 合并顺序

接口变化时采用：

```text
契约与迁移
  -> 服务端实现
  -> 前端消费
  -> 测试和文档
  -> 类型检查、全量测试、构建
```

### 6.4 评审

- 每个 PR 至少一名其他成员评审。
- 接口改动需要契约负责人参与。
- AI/RAG 与面试状态机交界由双方负责人共同评审。
- 报告字段与报告页面由 C 统一负责，A 负责 UI 规范评审。
- 知识字段与知识页面由 C 统一负责，A 负责 UI 规范评审。
- 语音前端、语音服务和语音配置由 A 统一负责，B 负责安全与凭证评审。
- 历史页面由 D 负责，B 提供接口，A 负责 UI 评审。
- 成员答辩和贡献说明使用 `docs/development-history.md` 与 Git 提交记录作为证据。

### 6.5 完成定义

一个任务只有同时满足以下条件才算完成：

- 功能可通过页面或 API 演示。
- 开工前已按 [功能交付检查清单](./feature-delivery-checklist.md) 列出输入边界、失败恢复、幂等并发、取消清理、安全和部署风险。
- 正常、错误和边界路径都有可读行为；越界或非法输入不会被静默丢弃。
- 契约、OpenAPI、文档、实现和测试中的成功状态、错误码和字段约束一致。
- 单元、集成、UI 集成和所需浏览器 E2E 已补齐；手工验证不能替代可重复自动测试。
- 外部服务使用单独的受控冒烟证据；评审者不需要共享真实密钥。
- 部署限制、单实例假设、生产开关和兼容期行为已在 PR 中披露。
- 定向测试、`pnpm test:contracts`、`pnpm typecheck`、`pnpm test`、`pnpm build` 通过；涉及浏览器流程时 `pnpm test:e2e` 通过。
- 评审意见已修复并重新验证；受影响模块负责人完成独立确认后才能转 Ready。

---

## 7. 成员分工表

> 成员真实姓名由团队补充。角色可以交换，但文件责任和接口责任必须明确。

| 角色 | 成员姓名 | 主责范围 | 备份负责人 | 共享接口责任 | 状态 |
| --- | --- | --- | --- | --- | --- |
| A 产品前端与语音 | 待填 | 全站 UI、面试主链路、设置页、完整语音、仪表盘 | C 负责 AI/报告页面，D 负责历史页面 | UI 规范、语音接口、前端 API | 待确认 |
| B 面试与工程平台 | 待填 | 状态机、题库、数据库、OpenAPI、CI、Docker | A 负责前端联调 | 面试接口、并发、数据和安全 | 待确认 |
| C AI/RAG 与报告 | 待填 | 知识、模型、RAG、评分、报告、模型设置 | B 负责后端平台支持 | AI 输入输出、知识/报告契约 | 待确认 |
| D 质量与交付证据 | 待填 | 历史页面、测试执行、截图、文档和演示 | A 负责历史页 UI 备份 | 验收证据、演示材料 | 待确认 |

### 7.1 A：产品前端、面试主链路与语音

A 的唯一前端体验负责人，负责建立并维护全站视觉与交互标准。

| 类别 | 负责内容 |
| --- | --- |
| 页面 | `/`、`/interview/new`、`/interview/[id]`、`/settings` |
| 共享前端 | `layout.tsx`、`app-shell.tsx`、共享 UI、`globals.css`、响应式和移动端 |
| 面试交互 | 文字输入、消息流、聊天气泡、进度、结束确认 |
| 完整语音 | 麦克风、录音、WAV 编码、转写、错误提示、阿里云服务和语音设置 |
| 仪表盘 | `/api/dashboard`、Dashboard Service、Dashboard 契约和首页展示 |
| 前端 API | `src/lib/api/**` |
| UI 评审 | 所有页面的视觉、交互和共享组件使用情况 |

主要文件：

```text
src/app/layout.tsx
src/app/page.tsx
src/app/interview/new/page.tsx
src/app/interview/[id]/page.tsx
src/app/settings/page.tsx
src/app/api/dashboard/route.ts

src/server/dashboard/service.ts
src/contracts/dashboard.ts
src/contracts/speech.ts

src/components/app-shell.tsx
src/components/interview/**
src/components/interview/interview-audio-controls.tsx
src/components/speech-settings-panel.tsx
src/components/settings/model-settings-panel.tsx
src/components/ui/**
src/components/role-icon.tsx
src/components/score-ring.tsx
src/app/globals.css
src/app/styles/interview.css
src/app/styles/print.css

src/lib/api/**
src/lib/audio-wav.ts
src/lib/microphone.ts
src/lib/keyboard.ts
src/lib/pending-answer.ts

src/app/api/speech/**
src/server/speech/**
src/server/openapi/paths/speech.ts

tests/ui.test.tsx
tests/speech.test.ts
tests/e2e/interview-flow.spec.ts
```

A 不负责：

- 面试状态、回答锁和结束锁。
- 岗位题库和数据库迁移。
- RAG 和 AI 评分。
- 报告和知识页面的业务实现。
- CI、Docker 和依赖升级决策。

验收证据：

- 所有产品页面可浏览器操作。
- 桌面和移动端截图。
- UI 测试和主链路 E2E。
- 真实语音配置、录音和转写闭环。

### 7.2 B：面试状态机、数据和工程平台

B 负责面试服务端正确性、数据完整性和工程运行平台。

| 类别 | 负责内容 |
| --- | --- |
| 面试状态机 | 创建、选题、回答、追问、进度、结束和超时 |
| 并发安全 | 回答幂等、回答锁、结束锁和过期锁恢复 |
| 数据 | 岗位、题库、会话、消息和 Dashboard 数据来源 |
| 平台 | SQLite、迁移、seed、HTTP、错误、访问控制、OpenAPI |
| 工程 | 依赖、锁文件、Docker、Compose 和 CI |
| 契约与 API | `common`、`interview`、`role`；面试、岗位、健康检查接口 |

主要文件：

```text
src/app/api/roles/route.ts
src/app/api/interviews/**
src/app/api/health/route.ts
src/app/api/openapi/route.ts

src/server/interview/**
src/server/openapi/document.ts
src/server/openapi/helpers.ts
src/server/openapi/paths/interviews.ts
src/server/openapi/paths/platform.ts
src/server/repositories/session-repository.ts
src/server/repositories/role-repository.ts
src/server/repositories/question-repository.ts
src/server/seed-data/roles.ts
src/server/seed-data/questions.ts

src/server/db/**
src/server/seed.ts
src/server/http.ts
src/server/errors.ts
src/server/settings/access.ts
src/server/settings/env-file.ts

src/contracts/common.ts
src/contracts/interview.ts
src/contracts/role.ts

tests/interview.test.ts
tests/db.test.ts
tests/contracts.test.ts

package.json
pnpm-lock.yaml
Dockerfile
docker-compose.yml
.github/workflows/ci.yml
```

B 不负责：

- 页面视觉和共享 UI。
- 录音和语音转写。
- AI 提示词、RAG 和评分标准。
- 报告页面和知识页面。

验收证据：

- 面试定向测试和并发测试。
- 数据库迁移测试。
- 契约测试。
- OpenAPI 冒烟。
- `pnpm typecheck`、全量测试、build 和 Docker 检查。

### 7.3 C：AI、RAG、报告与模型设置

C 负责模型能力、岗位知识、评分报告及其页面。

| 类别 | 负责内容 |
| --- | --- |
| AI | 模型协议、追问、过渡语、评估和规则回退 |
| RAG | 知识切片、岗位隔离、召回和排序 |
| 报告 | 五维评分、逐题复盘、来源、持久化和读取 |
| 模型设置 | 模型字段语义、连接测试和配置契约 |
| 页面 | `/knowledge`、`/report/[id]` |
| 契约与 API | `knowledge`、`report`、`settings` 以及对应接口 |

主要文件：

```text
src/app/knowledge/page.tsx
src/app/report/[id]/page.tsx
src/components/report/**
src/app/styles/report.css
src/app/styles/knowledge.css

src/app/api/knowledge/search/route.ts
src/app/api/interviews/[id]/report/route.ts
src/app/api/settings/**

src/server/openapi/paths/knowledge.ts
src/server/openapi/paths/report.ts
src/server/openapi/paths/settings.ts
src/server/ai/**
src/server/rag/**
src/server/repositories/report-repository.ts
src/server/settings/service.ts

knowledge/*.md

src/contracts/knowledge.ts
src/contracts/report.ts
src/contracts/settings.ts

tests/rag.test.ts
tests/report.test.ts
tests/llm-provider.test.ts
tests/settings.test.ts
docs/operations.md
```

C 不负责：

- 回答锁和结束锁。
- 数据库迁移和工程发布。
- 录音和阿里云语音。
- 共享 UI、全局 CSS 和导航。
- 历史记录页面。

C 的页面必须使用 A 的共享 UI 和设计令牌，明显视觉改动由 A 评审。

验收证据：

- RAG 命中、零命中和岗位隔离测试。
- 模型成功与失败回退测试。
- 报告持久化、并发结束和来源测试。
- 知识页面、报告页面和模型设置验证。

### 7.4 D：历史页面、测试与交付证据

D 以低风险产品页面和质量验证为主，不独立承担关键平台代码。
D 从历史页面、测试执行和文档开始参与；涉及前端规范时由 A 指导，涉及接口和数据时由 B 指导。

| 类别 | 负责内容 |
| --- | --- |
| 页面 | `/history` |
| 验证 | 定向测试、E2E、接口冒烟、截图和错误路径 |
| 文档 | 测试记录、演示脚本、需求验收证据和操作说明 |
| 协作 | Bug 清单、任务状态、演示材料和低风险辅助开发 |

主要文件：

```text
src/app/history/page.tsx

docs/development-history.md
docs/demo-script.md
docs/product-requirements-and-roadmap.md
README.md 的操作说明
Bug 清单、测试截图和演示材料
```

D 不独立负责：

- 面试锁、数据库迁移和 OpenAPI 核心结构。
- 阿里云核心调用和凭证管理。
- AI、RAG 和评分标准。
- 依赖升级、CI 和 Docker。
- 全局 UI、共享组件和 CSS。

D 的代码改动必须是小范围、可验证且有 A/B/C 对应负责人评审。

验收证据：

- 测试执行记录。
- 浏览器截图和移动端检查。
- 接口冒烟结果。
- Bug、修复和回归记录。
- 演示脚本与答辩材料。

---

## 8. 开发时间计划表

> 待补充具体日期、里程碑和验收标准。

| 阶段 | 时间范围 | 目标 | 主要交付物 | 负责人 | 验收证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 基线统一 | 待填 | 所有成员从同一可运行基线开发 | 主线、环境说明、首次构建 | 待填 | CI 和本地运行记录 | 待确认 |
| 契约与边界固定 | 待填 | 固定分工和共享文件责任人 | 分工表、CODEOWNERS、接口评审规则 | 待填 | 文档评审记录 | 待确认 |
| 并行功能开发 | 待填 | 四个主责域并行推进 | 功能 PR、定向测试 | 待填 | 测试和演示截图 | 待确认 |
| 集成联调 | 待填 | 完成跨模块接口联调 | 面试、报告、语音、设置闭环 | 待填 | E2E 和接口冒烟 | 待确认 |
| 质量收口 | 待填 | 修复缺陷、补全文档和测试 | 发布候选版本 | 待填 | 全量 CI、构建、检查清单 | 待确认 |
| 答辩交付 | 待填 | 完成演示和材料 | 演示脚本、测试记录、贡献说明 | 待填 | 最终仓库和演示记录 | 待确认 |

时间规划建议：

- 先做基线和契约，不在接口未稳定时让四人同时写页面和服务。
- 每个里程碑必须有一个可演示结果，而不是只列“写了多少代码”。
- 每个成员的计划都应包含开发、测试、文档和评审时间。
- 至少预留一个独立的集成联调阶段。

---

## 9. 任务矩阵模板

| 任务 | 负责人 | 协作人 | 计划时间 | 代码范围 | 验收标准 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 共享 UI 与 A 负责页面 | A | C/D | 待填 | A 页面、`src/components/**`、`globals.css` | UI、响应式和 E2E | 待确认 |
| 完整语音链路 | A | B | 待填 | `src/app/api/speech/**`、`src/server/speech/**`、语音前端 | 语音测试和现场验证 | 待确认 |
| 仪表盘 | A | B | 待填 | Dashboard 页面、接口、服务和契约 | 首页和趋势验证 | 待确认 |
| 面试状态机与题库 | B | A/C | 待填 | `src/server/interview/**`、面试 API、题库 | 并发、幂等和面试测试 | 待确认 |
| 数据库与工程平台 | B | D | 待填 | `src/server/db/**`、OpenAPI、CI、Docker | 数据库、CI 和构建 | 待确认 |
| AI、RAG 与报告 | C | B/A | 待填 | `src/server/ai/**`、`src/server/rag/**`、报告页面 | RAG、报告和回退测试 | 待确认 |
| 模型设置 | C | A | 待填 | 模型设置 API、服务、契约和页面区域 | 设置和模型连接测试 | 待确认 |
| 历史记录 | D | A/B | 待填 | `src/app/history/page.tsx` | 列表、状态和报告跳转 | 待确认 |
| 测试与交付证据 | D | A/B/C | 待填 | 测试记录、演示、截图和需求追踪 | 全量验收证据 | 待确认 |

---

## 10. 风险与依赖记录

| 风险或依赖 | 影响 | 当前措施 | 负责人 | 状态 |
| --- | --- | --- | --- | --- |
| 共享契约频繁修改 | 前后端反复返工 | 契约按领域单写、单独评审、CI 校验 | B/C/A | 待确认 |
| A 前端和语音工作量过大 | 主链路进度阻塞 | C/D 负责领域页面，D 承担测试和文档 | A | 待确认 |
| 模型服务不可用或超时 | 追问和报告失败 | 规则引擎回退 | C | 待确认 |
| 阿里云凭证或网络异常 | 语音回答不可用 | 错误提示、设置测试和资源释放 | A | 待确认 |
| 数据库或锁语义错误 | 重复回答、并发推进或报告重复 | 版本锁、幂等、定向测试和代码评审 | B | 待确认 |
| SQLite 单机限制 | 不适合多实例高并发 | 当前限定单机演示 | B | 待确认 |
| 测试证据不完整 | 影响答辩贡献说明 | D 汇总每模块测试和截图证据 | D | 待确认 |

---

## 11. 文档维护规则

- 架构、文件所有权和共享文件规则变化时，必须更新本文档。
- 成员姓名、时间计划和任务分工确认后，补全第 7 至第 10 节。
- 每次里程碑结束更新任务状态和验收证据。
- 本文档只记录团队协作和工程边界，不替代 API 契约、运行手册和开发历史。
- 任何成员发现文档与代码不一致时，应以当前代码和可执行测试为准，并及时修正文档。
- 不再新增第二份团队流程或分工文档；新增合作规则必须合并进本文档。
