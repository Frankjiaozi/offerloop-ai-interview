# OfferLoop 架构说明

> 状态：当前技术架构
> 更新时间：2026-12-11
> 文件所有权、协作流程和成员分工见[合作开发手册](../03-development/team-collaboration.md)。

## 1. 产品边界与请求链路

OfferLoop 是面向计算机相关专业学生的单机 AI 模拟面试 MVP，核心闭环为：

1. 选择岗位、难度、模式、题量和关注点。
2. 服务端从岗位题库和本地知识库生成面试计划。
3. 学生通过文字或阿里云语音转写提交回答。
4. AI 或规则引擎生成追问、过渡语和下一题。
5. 结束后生成五维评分、逐题复盘和行动建议。
6. 在首页、历史页和报告中查看成长趋势。

整个应用是 Next.js 16 App Router 单体项目，依赖方向保持单向：

```text
页面 / 组件 / hooks
        │
        ▼
src/lib/api/*                 浏览器领域 API 客户端
        │
        ▼
src/app/api/**/route.ts       REST 路由，只做校验、调用和错误映射
        │
        ▼
src/server/**                 领域服务、AI、RAG、语音和设置
        │
        ▼
src/server/repositories/**    SQL、事务、锁和 row ↔ domain 映射
        │
        ▼
Node.js 内置 SQLite + data/offerloop.db
```

`src/contracts/**` 横跨各层，提供前后端共享的 Zod Schema 和类型；它约束数据边界，但不承载业务规则。

## 2. 当前目录与模块边界

### 2.1 页面与前端组合层

| 目录或文件 | 责任 |
| --- | --- |
| `src/app/page.tsx` | 首页和成长总览 |
| `src/app/interview/new/page.tsx` | 岗位、难度、题量和关注点配置 |
| `src/app/interview/[id]/page.tsx` | 面试间页面组装 |
| `src/app/report/[id]/page.tsx` | 报告页面组装 |
| `src/app/history/page.tsx` | 全部练习记录 |
| `src/app/knowledge/page.tsx` | 本地知识库检索 |
| `src/app/settings/page.tsx` | 模型与语音设置入口 |
| `src/app/layout.tsx` | 根布局、导航和全局设计令牌 |
| `src/components/**` | 业务组件、面试 hooks 和通用 UI 原语 |

面试间已从单页大文件中解耦：

- `use-interview-session.ts`：会话数据加载、回答提交和结束流程。
- `use-interview-audio.ts`：录音、WAV 编码、转写和语音播报。
- `interview-message-list.tsx`：消息流与等待状态。
- `interview-composer.tsx`：文字输入、输入法保护和录音入口。
- `interview-audio-controls.tsx`：麦克风选择和录音状态。
- `interview-sidebar.tsx`：进度、问题预览和结束入口。
- `finish-interview-dialog.tsx`：结束确认和错误反馈。

报告页拆为 `report-overview.tsx`、`report-insights.tsx` 和 `question-review-list.tsx`；模型设置表单独立为 `model-settings-panel.tsx`。

### 2.2 浏览器 API 客户端

| 文件 | 责任 |
| --- | --- |
| `src/lib/api/client.ts` | fetch、统一错误、响应 Schema 校验 |
| `src/lib/api/interview.ts` | 面试创建、读取、回答和结束 |
| `src/lib/api/knowledge.ts` | 知识检索 |
| `src/lib/api/settings.ts` | 模型设置和连接测试 |
| `src/lib/api/speech.ts` | 语音设置、链路测试和转写 |

页面和组件只调用这些领域客户端，不直接拼接口地址或解释 HTTP 响应。

### 2.3 REST 路由

`src/app/api/**/route.ts` 保持薄层：

- 解析和校验请求。
- 调用对应 Service 或领域操作。
- 把领域错误映射为统一错误响应。
- 返回共享契约定义的响应。

路由按平台、面试、知识、设置、语音和 OpenAPI 分组。`/api/openapi` 路由本身只返回聚合文档。

### 2.4 共享契约

`src/contracts/` 按领域拆分：

- `common.ts`：通用 ID、分页、错误和时间字段。
- `role.ts`：岗位。
- `interview.ts`：创建、会话、回答和进度。
- `knowledge.ts`：知识片段与检索。
- `report.ts`：五维评分、逐题复盘和完成方式。
- `dashboard.ts`：成长面板聚合。
- `settings.ts`：模型设置与连接测试。
- `speech.ts`：阿里云设置和转写结果。

契约的运行时约束由 Zod 实现。字段变更会同时影响 TypeScript 调用方、请求校验、响应校验、Repository 映射、OpenAPI 和契约测试。

### 2.5 服务端领域层

| 目录 | 责任 |
| --- | --- |
| `src/server/interview/operations/` | 面试创建、查询、回答、结束、映射和计划编排 |
| `src/server/dashboard/` | 首页和历史聚合 |
| `src/server/ai/` | LLM 适配、追问、评估和规则回退 |
| `src/server/rag/` | 岗位知识检索 |
| `src/server/speech/` | 阿里云 Token、一句话识别和语音设置 |
| `src/server/settings/` | 模型设置、本机访问限制和 `.env.local` 写入 |
| `src/server/openapi/` | OpenAPI 3.1 文档、领域路径和 Schema 组件 |
| `src/server/repositories/` | SQL、事务、锁和行对象映射 |
| `src/server/db/` | SQLite 连接、迁移、事务和 schema |
| `src/server/seed-data/` | 岗位和题库种子数据 |

面试操作拆分如下：

- `create.ts`：选题、创建会话和首题。
- `queries.ts`：会话和消息读取。
- `answer.ts`：幂等、回答锁、AI/规则反馈和版本推进。
- `finish.ts`：结束锁、报告生成和事务提交。
- `planner.ts`：题量、难度和关注点计划。
- `mappers.ts`：领域对象和 DTO 映射。

`session-repository.ts` 暂不继续拆分。它同时持有会话、消息、回答锁、结束锁和聚合查询，但这些能力共享同一事务边界。仅按文件行数拆开会让锁语义跨模块，增加重复推进和报告不一致风险；只有出现明确性能或测试瓶颈时才重新评估。

### 2.6 样式

| 文件 | 责任 |
| --- | --- |
| `src/app/globals.css` | 设计令牌、基础样式和通用布局 |
| `src/app/styles/interview.css` | 面试间领域样式 |
| `src/app/styles/report.css` | 报告领域样式 |
| `src/app/styles/knowledge.css` | 知识库领域样式 |
| `src/app/styles/print.css` | 打印样式 |

共享设计令牌和根布局仍由单一负责人维护，领域页面可以在各自 CSS 中扩展，不直接复制全局规则。

## 3. 核心业务流

### 3.1 创建面试

```text
/interview/new
  -> POST /api/interviews
  -> contracts/interview
  -> interview/operations/create
  -> planner + RAG + repositories
  -> 创建会话、首题和开场消息
```

正式题目、题号和进度由服务端确定，模型只生成受约束的反馈文本。

### 3.2 提交回答

```text
面试输入区
  -> POST /api/interviews/{id}/answers
  -> 校验 clientMessageId 幂等
  -> 获取回答处理锁
  -> 持久化学生回答
  -> 汇总当前题目的完整对话线程和已追问次数
  -> 模型选择 follow_up / next_question / finish 并生成口语回复
  -> 按最多两次追问的约束校验动作
  -> 按 version 条件推进题目和消息
```

回答采用两阶段事务：先保存并锁定，再调用模型，最后基于会话版本号提交进度。进程中断后相同 `clientMessageId` 可以安全重试。

### 3.3 生成报告

```text
结束操作
  -> POST /api/interviews/{id}/finish
  -> 获取结束处理锁
  -> 读取消息和每道题的 RAG 上下文
  -> AI/规则生成五维报告
  -> 同一事务提交会话分数、完成时间和报告快照
```

回答锁和结束锁都具备超时回收。重复结束返回同一持久化报告，避免并发生成多份报告。

### 3.4 语音回答

```text
浏览器录音
  -> 16 kHz / 16 bit / 单声道 WAV
  -> POST /api/speech/transcribe
  -> 服务端阿里云 NLS Token + 一句话识别
  -> 转写文本回到输入框
  -> 与文字回答共用提交和分析链路
```

AccessKey 和 NLS Token 不进入浏览器。详细配置与故障排查见[运行、配置与外部服务手册](./operations.md)。

## 4. 关键设计约束

- 前端不得直接读取数据库或拼装 AI 提示词，只能通过 `/api/*` 和领域 API 客户端访问。
- 所有接口输入输出必须有 Zod Schema；路由只做解析、调用服务和错误映射。
- 数据访问统一经过 Repository，AI 模块不直接执行 SQL。
- AI 模块只处理已持久化消息和检索片段，不直接推进会话状态。
- 回答必须先落库再调用模型；模型失败时回退规则引擎，已保存回答不丢失。
- 面试会话用 `version + processing_client_message_id` 控制回答处理权。
- 结束流程用 `finishing_token` 冻结，报告和会话分数在同一事务提交。
- RAG 严格按岗位隔离；零命中不注入无关知识；报告保留来源标题、文件和摘要。
- 数据库文件不进入版本库，知识库 Markdown 进入版本库。
- 不为拆分而拆分：共享事务、锁和设计令牌优先保持完整边界。

## 5. 数据与状态

SQLite 保存角色、问题、知识片段、会话、消息、处理锁和报告。迁移在首次请求时执行，数据库单例由运行时管理。

主要状态：

- 会话：进行中、已完成。
- 题目：当前题号、已答题数、当前题已追问次数（上限 2）。
- 回答处理：空闲、处理中、超时回收。
- 结束处理：空闲、生成中、超时回收。
- 报告完成方式：`all_questions`、`manual`、`timeout`。

## 6. 工程债务与演进方向

以下事项不阻塞单机实训交付：

- OpenAPI 已按领域拆分；后续可从路由或契约元数据自动生成路径，减少手工文档漂移。
- `session-repository.ts` 在事务边界稳定后再评估按查询、写入、锁和聚合拆分。
- 设置页仍有局部样式留在页面内，按实际冲突再迁入领域 CSS。
- 生产部署需要把 SQLite 单例扩展为多实例数据库方案，并补充写锁压力测试。
- 接入身份认证后，为会话、报告、仪表盘和设置增加 `userId` 数据隔离和索引。
- RAG 从词法检索升级为混合向量检索时保持 `KnowledgeSnippet` 契约不变。
- 增加回答锁和结束锁的长时间压力测试。
- 覆盖麦克风权限拒绝、语音 API 不可用和网络重试的浏览器矩阵。
- 使用真实模型建立 10～15 条评分金标集。

## 7. 文档职责

- 产品范围、功能责任和需求追踪：[product-requirements-and-roadmap.md](./product-requirements-and-roadmap.md)
- API 字段和错误码：[api-contract.md](./api-contract.md)
- 分工、所有权和 Git 流程：[team-collaboration.md](../03-development/team-collaboration.md)
- 运行、凭证和故障排查：[operations.md](./operations.md)
- 测试与整改历史：[development-history.md](../03-development/development-history.md)
