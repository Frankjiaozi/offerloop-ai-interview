# OfferLoop 开发、测试与整改记录

> 状态：历史与验证记录
> 更新时间：2026-12-18
> 说明：本文档保存迭代里程碑、测试证据和外部评审整改结果。当前产品能力以[产品需求与路线图](../01-project/product-requirements-and-roadmap.md)为准，当前工程结构以[架构说明](../01-project/architecture.md)为准。

## 1. 迭代里程碑

| 日期 | 迭代 | 完成内容 | 验证 |
| --- | --- | --- | --- |
| 2026-12-09 | 工程基线 | 契约、SQLite 迁移、模块边界、协作规范 | 契约与数据库定向测试 |
| 2026-12-09 | 核心后端 | 四岗位题库、RAG、多轮会话、五维报告 | RAG、面试、报告定向测试 |
| 2026-12-09 | 并发整改 | 会话版本、回答锁、结束锁、模型题面约束 | 并发回答与并发结束测试 |
| 2026-12-10 | 前端体验 | 仪表盘、配置、对话间、报告、历史、知识库 | UI 测试、桌面/移动截图 |
| 2026-12-10 | 交付整改 | 幂等键、输入法、语音释放、API 契约校验、模型 HTTP 适配、Docker/CI | 类型检查、定向测试、生产构建 |
| 2026-12-11 | 领域解耦 | 契约、API 客户端、面试操作、OpenAPI 路径和领域 CSS 拆分；面试间组件化 | 类型检查、全量 Vitest、构建、E2E |
| 2026-12-11 | 文档收敛 | 合并需求追踪、维护项、运行配置和历史记录，建立单一文档入口 | 链接检查和文档差异检查 |
| 2026-12-15 | 材料个性化 | 简历/目标 JD/项目材料输入与摘要、材料片段透传、报告材料来源、材料文档 | C 服务端 4 文件/21 测试；S1–S6（S4 SKIP）；D 页面材料 E2E |
| 2026-12-16 | E2E 收尾 | D3 材料 E2E、正式 E2E 入口纳入全部 spec、README 远程仓库地址 | Chrome E2E 3/3；D 侧证据归档 |
| 2026-12-17 | 契约与工程配置 | 实时语音契约 PR #22、pnpm storeDir PR #24；D4/D5 已合并（4fe89b6/16d82a4） | 17 文件/98 测试；E2E 3/3 |
| 2026-12-18 | 语音网关契约与 CI | PR #30 语音网关运行配置契约、PR #31 Python 网关 CI | 契约 17/17；17 文件/103 测试；E2E 3/3 |

## 2. 当前验证结果

截至 2026-12-18（main `764081c`，已包含 PR #30/#31），当前工作区的最近一次完整验证结果：

- `pnpm typecheck` 通过。
- `pnpm test` 通过：17 个测试文件、103 个测试。
- `pnpm build` 通过。
- Playwright E2E 通过：3/3（Chrome；`test:e2e` 已纳入全部 E2E spec）。
- `git diff --check` 通过。
- C 侧材料服务端证据：4 文件/21 测试通过；服务端 E2E S1–S6，S4 SKIP（真实模型追问未验证）。
- D 侧材料证据：[测试记录](./testing-record.md)、[缺陷与已知问题清单](./bug-list.md)。

当前测试分布（17 个文件 / 103 个测试）：

| 模块 | 测试文件 | 数量 | 主要覆盖 |
| --- | --- | ---: | --- |
| 材料与契约 | `tests/materials.test.ts`、`tests/contracts-materials.test.ts`、`tests/material-drafts.test.ts`、`tests/contracts.test.ts` | 37 | 材料解析/摘要过滤、输入校验、语音网关运行配置、错误边界 |
| 面试与报告 | `tests/interview.test.ts`、`tests/interview-materials-passthrough.test.ts`、`tests/report.test.ts`、`tests/coach-materials.test.ts`、`tests/evaluator-materials.test.ts` | 27 | 材料透传、追问/评分、五维报告、并发与幂等 |
| 模型/设置/语音 | `tests/llm-provider.test.ts`、`tests/settings.test.ts`、`tests/speech.test.ts` | 20 | 模型适配、密钥脱敏、本机限制、语音设置与 WAV |
| RAG/数据库/OpenAPI | `tests/rag.test.ts`、`tests/db.test.ts`、`tests/openapi.test.ts` | 11 | 知识检索隔离、迁移与事务、路径聚合 |
| UI | `tests/ui.test.tsx`、`tests/material-input-section.test.tsx` | 8 | 输入法/幂等/消息流、材料输入区 |

运行全量测试：

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## 3. 阶段性定向测试记录

开发过程中曾按模块执行定向测试。以下记录说明验证演进过程；若与“当前验证结果”冲突，以最新全量结果为准。

### 3.1 工程基线

已执行：

```powershell
pnpm test:contracts
pnpm test:db
pnpm typecheck
```

阶段结果：

- 契约测试最初为 3/3；新增阿里云语音契约后扩展为 4/4。
- 数据层 4/4：建表、迁移幂等、事务回滚、异步回调拒绝。
- 类型检查通过。

### 3.2 题库、RAG、面试与报告

已执行：

```powershell
pnpm test:rag
pnpm test:interview
pnpm test:report
pnpm test:llm
pnpm typecheck
pnpm build
```

阶段结果：

- RAG 3/3：岗位知识入库、Spring 事务命中、零命中不注入无关知识。
- 面试最初 3/3，后来补充处理锁回收和超时拒绝，扩展为 5/5。
- 报告最初 2/2，后来补充超时标记、RAG 来源和旧报告兼容，扩展为 4/4。
- 模型适配最初 1/1，后来补充 Responses API，扩展为 2/2。
- 类型检查和生产构建通过。

### 3.3 前端体验

已执行：

```powershell
pnpm test:ui
pnpm test:settings
pnpm test:e2e
pnpm typecheck
pnpm build
```

浏览器关键路径：

1. 首页 API 数据正常加载。
2. 选择 Java 后端并创建面试。
3. 输入技术回答，收到追问或下一题，进度从 1/5 更新到 2/5。
4. 结束面试后生成综合分 77 的五维报告。
5. 练习记录、成长面板和 RAG 知识检索正常。
6. 390×844 移动端岗位配置页无横向溢出。

阶段结果：

- UI 测试最初 4/4；面试间组件拆分后扩展为 6/6。
- 模型设置 3/3。
- Playwright 2/2：完整面试主链路；模型设置页离线连接测试。
- 类型检查和生产构建通过。

### 3.4 阿里云语音识别

已执行：

```powershell
pnpm test:contracts
pnpm test:settings
pnpm test:speech
pnpm typecheck
pnpm test:e2e
pnpm build
docker compose config --quiet
```

阶段结果：

- 契约与设置测试合计 11/11：语音设置脱敏、地域持久化、本机访问限制和缺参拒绝。
- 语音模块 11/11：Realtek 麦克风默认选择、16k/16bit/单声道 WAV、下采样、伪造 WAV 头拒绝、分块超限 413、远程访问拒绝、地域网关、超时映射和无语音错误。
- Playwright 2/2：面试主链路及设置页阿里云语音配置入口可见。
- 类型检查、生产构建和 Docker Compose 语法检查通过。

真实阿里云识别需要在 `/settings#speech` 填写项目凭证并点击“测试语音链路”。现场验证中，RAM 用户 `offerloop-speech` 完成 `AliyunNLSSpeechServiceAccess` 账号级授权，官方示例音频成功返回“北京的天气。”，实测约 915 ms。

### 3.5 材料个性化

已执行与证据（2026-12-15～2026-12-17）：

- C 侧自动化服务端测试 4 个文件/21 项通过；服务端 E2E S1–S6，S4 SKIP（真实模型追问未验证）。
- C 的项目材料验收通过人工 3 材料会话覆盖；自动化 E2E 使用 1 份简历 + 1 份目标 JD。
- D 侧 `tests/e2e/materials-flow.spec.ts` 通过：填简历与目标 JD → 面试 → 五维报告显示材料来源。
- 正式 `pnpm test:e2e` 通过 3/3（Chrome）；旧 D 侧截图已过期并从当前文档包移除。
- 当前主链路通过不等于真实模型追问已验证；S4 和真实模型凭据依赖仍未完成。

## 4. 接口冒烟与视觉检查

历史接口冒烟：

- `GET /api/openapi`：200；当时响应约 19 KB，当前随领域路径扩展约 33 KB。
- `POST /api/interviews` 非法 JSON：400 `INVALID_JSON`。
- `GET /api/interviews?limit=abc`：422 `VALIDATION_ERROR`。

桌面检查页面：

- 首页
- 岗位配置
- 面试间
- 报告
- 练习记录
- 知识库

移动检查页面：

- 岗位配置页导航切换为底部栏，卡片变为单列，无横向溢出。

## 5. 外部评审整改

已完成：

- Dockerfile 依赖的 `public/` 目录已补齐，`docker compose config` 通过。
- OpenAPI 已补齐 `limit` 查询参数、动态路径 `id`、知识检索响应、报告响应和主要错误响应，并进一步拆成领域路径片段。
- 回答锁和结束锁超过 10 分钟会自动回收；服务启动、读取会话、提交回答和结束面试都会触发检查。
- 面试达到 `durationMinutes` 后，服务端拒绝新回答，前端提示生成报告。
- 报告新增“按计划完成、提前结束、超时结束”和已答题数。
- 报告逐题新增 RAG 知识依据：标题、来源文件和片段摘要。
- OpenAI-compatible 请求新增 `max_tokens`、请求超时和重试上限。
- 关注点已参与选题分桶，测试验证“事务”关注点会优先产生事务题。
- Playwright 主链路覆盖首页、创建面试、回答、追问、报告和 RAG 依据。
- 新增 `/settings` 可视化设置：API Key 输入、显示切换、连接测试、保存 `.env.local`、脱敏和重启提示。
- 默认推荐 Chrome/Edge；浏览器语音失败时保留完整文字降级。
- 共享契约、前端 API 客户端、面试操作、OpenAPI 路径和领域 CSS 已完成合理拆分。
- `server/data` 已更名为 `server/seed-data`，避免与 Repository 数据访问层混淆。
- `session-repository.ts` 继续保留为一个模块，优先保证锁和事务边界完整，不为降低行数而制造跨文件事务风险。

仍依赖外部条件：

- 真实付费模型密钥：代码和 HTTP 适配已测试，但仍需团队使用自己的 Key 跑一场并保存截图、耗时和费用。
- GitHub 远程仓库：创建远程和邀请成员需要仓库所有者操作。
- 四位成员真实贡献：姓名、分支、PR、代码路径和验证证据必须由团队补全，不能伪造。
- Docker daemon：配置已校验、standalone 构建已生成；当前机器 daemon 未运行，镜像构建需在 Docker 可用环境完成。

## 6. 尚未自动化

- 真实麦克风权限拒绝和浏览器兼容矩阵。
- 阿里云真实账号的现场识别、费用和并发限额验证；自动化测试不包含用户私有凭证。
- 配置真实付费模型的现场联调、费用和时延测试。
- 多实例部署、数据库备份恢复和长时间并发压力测试。
- 真实导师对报告评分标准的人工复核。

这些事项的工程方向和维护原则已合并进[架构说明](../01-project/architecture.md)的“工程债务与演进方向”章节。

## 7. 演示口径

不要说“所有追问完全由大模型动态生成”。准确表述为：

> 系统同时支持规则追问和真实 LLM 追问。默认 mock 模式保证离线演示；配置 OpenAI-compatible 模型后，追问、总结和评分走真实模型，规则负责题目控制、证据约束和故障降级。

## 8. 答辩个人陈述模板

每位成员准备四句话：

1. 我负责的任务和对应文件路径。
2. 我做出的关键技术或产品决策。
3. 我遇到的真实问题与解决过程。
4. 我提交的测试、文档或演示证据。
