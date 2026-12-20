# OfferLoop

OfferLoop 是一个面向计算机专业学生的 AI 模拟面试与能力提升平台。系统通过岗位题库、本地 RAG 知识库、多轮对话、语音输入和结构化复盘，帮助学生获得可重复、可量化、贴近真实面试的练习反馈。

## 演示视频

[![OfferLoop AI 模拟面试完整演示](docs/assets/offerloop-demo-poster.jpg)](docs/assets/offerloop-demo.mp4)

点击预览图查看完整演示视频（约 1 分 26 秒）。演示覆盖岗位选择、模拟面试、动态追问、能力报告、历史趋势与本地 RAG 知识库。

## 当前状态

- [x] 工程基线、数据契约、SQLite 数据层
- [x] 岗位题库、RAG、面试状态机、五维报告与 REST API
- [x] 仪表盘、面试对话间、能力报告、历史记录与知识库
- [x] 种子数据、部署、演示、测试记录与验收文档

## 核心能力

- 四个岗位：Java 后端、Web 前端、Python 算法、测试工程师。
- 40 道岗位主问题，包含技术、项目、场景和行为题，并有追问和参考要点。
- 本地知识库 RAG，检索严格按岗位隔离，零命中不注入无关内容。
- 简历、目标 JD 与项目材料输入，材料摘要/片段进入追问和评分，报告展示材料来源。
- 文字和阿里云语音转写两种回答方式，回答、追问、题号和消息顺序持久化。
- 技术正确性、知识深度、逻辑严谨性、表达沟通、岗位匹配度五维报告。
- 会话版本锁、回答幂等、并发结束保护，模型失败自动回退规则引擎。
- 历史趋势、逐题复盘、行动建议、打印版报告与移动端适配。

## 技术栈

- Next.js App Router + React + TypeScript
- Zod 契约校验
- Node.js 24 内置 SQLite
- OpenAI-compatible LLM 适配层，默认使用可离线演示的规则引擎
- 阿里云智能语音交互一句话识别 + 浏览器 SpeechSynthesis
- Vitest 全量与定向测试

## 目录

```text
knowledge/             本地岗位知识库
src/app/               Next.js 页面和 REST API
src/components/        业务组件、面试 hooks 与设计原语
src/contracts/         按领域拆分的前后端共享 Zod 契约
src/lib/api/           浏览器领域 API 客户端
src/server/            数据层、RAG、AI、语音和面试服务
tests/                 单元、集成和端到端测试
docs/                  当前规范、运行手册和历史证据
```

## 主要页面

- `/`：训练总览与能力趋势
- `/interview/new`：岗位、难度、模式和关注点配置
- `/interview/[id]`：语音/文字多轮面试间
- `/report/[id]`：五维报告与逐题复盘
- `/history`：全部练习记录
- `/knowledge`：本地 RAG 知识库检索
- `/settings`：可视化模型与 API 配置、连接测试

## 本地运行

```bash
node --version   # 需要 >= 24
pnpm install
cp .env.example .env.local
pnpm dev
```

打开 <http://localhost:3000>。不配置模型密钥时，系统使用可离线运行的 mock 提供方。

默认模型配置为 OpenCode Go 的 `deepseek-v4.1-flash`。在 `.env.local` 中设置：

```dotenv
LLM_PROVIDER=openai-compatible
LLM_WIRE_API=responses
LLM_BASE_URL=http://127.0.0.1:57321/v1
LLM_API_KEY=your-key
LLM_MODEL=deepseek-v4.1-flash
```

也可以直接打开 `/settings`，在系统页面填写 Base URL、模型、API Key
并测试连接。保存后写入 `.env.local`，需要重启服务生效。

如果使用标准 OpenAI 或其他兼容服务，可在设置页把协议改成
`Chat Completions` 并替换 Base URL 和模型名称。

语音回答使用阿里云一句话识别。在 `/settings#speech` 填写地域、项目
AppKey 和 RAM 用户的 AccessKey，随后点击“测试语音链路”验证完整调用。
AccessKey 只保存在服务端 `.env.local`，详细步骤见
[运行与外部服务手册](docs/operations.md)。
面试间录音默认优先选择 `麦克风阵列 (Realtek(R) Audio)`，仍可在输入框下方手动切换设备。

## 接口与测试

- 机器可读 OpenAPI：`GET /api/openapi`
- 健康检查：`GET /api/health`
- 全量测试：`pnpm test`（当前 17 个测试文件、103 个测试）
- 定向测试脚本：`pnpm test:contracts`、`test:db`、`test:rag`、`test:interview`、`test:report`、`test:llm`、`test:settings`、`test:speech`、`test:ui`
- 端到端主链路：`pnpm test:e2e`
- 类型检查：`pnpm typecheck`
- 生产构建：`pnpm build`

## 提交材料索引

赛题第六章要求的三项材料在仓库中的位置：

1. 项目源代码：`src/`、`knowledge/`、`tests/`
2. 本地知识库资料：[knowledge](knowledge)
3. 工程开发过程文档：[docs](docs)，包括产品需求与追踪、架构、接口、合作开发、Git 约定、运行手册、测试历史和演示脚本
4. 项目 Git 远程仓库：https://github.com/Frankjiaozi/offerloop-ai-interview

## 文档入口

- 架构与模块边界：[docs/architecture.md](docs/architecture.md)
- 产品需求、功能责任与赛题追踪：[docs/product-requirements-and-roadmap.md](docs/product-requirements-and-roadmap.md)
- 合作开发手册（含分工、时间计划、Git 约定和文件所有权）：[docs/team-collaboration.md](docs/team-collaboration.md)
- 接口契约：[docs/api-contract.md](docs/api-contract.md)
- 运行、模型联调、阿里云语音与部署：[docs/operations.md](docs/operations.md)
- 迭代、测试与外部评审整改历史：[docs/development-history.md](docs/development-history.md)
- 材料个性化设计与协作口径：[docs/materials-personalization-design.md](docs/materials-personalization-design.md)、[docs/materials-personalization-standards.md](docs/materials-personalization-standards.md)
- 测试记录与验收证据：[docs/testing-record.md](docs/testing-record.md)
- 缺陷与已知问题清单：[docs/bug-list.md](docs/bug-list.md)
- 演示脚本：[docs/demo-script.md](docs/demo-script.md)
