# OfferLoop

OfferLoop 是一个面向计算机专业学生的 AI 模拟面试与能力提升平台。系统通过岗位题库、本地 RAG 知识库、多轮文字与实时语音交互、面试官语音播报和结构化复盘，帮助学生获得可重复、可量化、贴近真实面试的练习反馈。

## 提交材料索引

最终提交包含以下四项：

1. 项目源代码：[src](src)、[services/voice-gateway](services/voice-gateway/)、[knowledge](knowledge)、[tests](tests)、[public](public) 及根目录构建配置
2. 本地知识库资料：[knowledge](knowledge)
3. 工程开发过程文档：[docs](docs)，包括产品需求与追踪、架构、接口、合作开发、Git 约定、运行手册、测试历史和演示脚本
4. 项目 Git 远程仓库：GitHub（`origin`）https://github.com/Frankjiaozi/offerloop-ai-interview ；Gitee（`gitee`）https://gitee.com/frankjiaozi/offerloop-ai-interview

## 界面预览

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/interview-setup.png" alt="开始面试页面：选择面试目标、面试模式和个性化材料">
      <br>
      <sub>开始面试：岗位与模式选择、材料个性化配置</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/interview-room.png" alt="AI 面试间：AI 面试官提问、回答输入与实时转录">
      <br>
      <sub>AI 面试间：实时提问、语音作答与实时转录</sub>
    </td>
  </tr>
</table>

## 当前状态

- [x] 工程基线、数据契约、SQLite 数据层
- [x] 岗位题库、RAG、面试状态机、五维报告与 REST API
- [x] 仪表盘、面试对话间、能力报告、历史记录与知识库
- [x] 浏览器 SmallWebRTC、阿里云实时识别与 CosyVoice 语音播报
- [x] 种子数据、Next.js 本地/容器单机配置、演示脚本和工程文档

## 核心能力

- 四个岗位：Java 后端、Web 前端、Python 算法、测试工程师。
- 40 道岗位主问题，包含技术、项目、场景和行为题，并有追问和参考要点。
- 本地知识库 RAG，检索严格按岗位隔离，零命中不注入无关内容。
- 简历、目标 JD 与项目材料输入；简历支持文本粘贴及 PDF/DOCX 导入，材料摘要和片段进入追问与评分，报告展示材料来源。
- 支持文字输入和实时语音作答：浏览器通过 SmallWebRTC 连接独立语音网关，阿里云实时识别生成最终转写，面试官回复经 CosyVoice 合成后播放；回答、追问、题号和消息顺序统一持久化。
- 技术正确性、知识深度、逻辑严谨性、表达沟通、岗位匹配度五维报告。
- 会话版本锁、回答幂等、并发结束保护，模型失败自动回退规则引擎。
- 历史趋势、逐题复盘、行动建议、打印版报告与移动端适配。

## 技术栈

- Next.js App Router + React + TypeScript
- Zod 契约校验
- Node.js 24 内置 SQLite
- OpenAI-compatible LLM 适配层，默认使用可离线演示的规则引擎
- Python 3.12 + Pipecat + SmallWebRTC + Silero VAD 独立实时语音网关
- 阿里云智能语音交互实时识别 + 百炼 CosyVoice 语音合成，支持显式配置阿里云 NLS TTS 回退
- Vitest、Playwright 与 Python unittest 测试

## 目录

```text
knowledge/                 本地岗位知识库
services/voice-gateway/    实时语音网关、VAD、实时识别与语音合成
src/app/                   Next.js 页面和 REST API
src/components/            业务组件、面试 hooks 与设计原语
src/contracts/             按领域拆分的前后端共享 Zod 契约
src/lib/api/               浏览器领域 API 客户端
src/server/                数据层、RAG、AI、语音会话和面试服务
public/                    页面静态资源
data/                      本地运行时数据库
tests/                     Vitest、Playwright 和协议测试
docs/                      分类后的项目、AI、开发过程与验收文档
```

## 主要页面

- `/`：训练总览与能力趋势
- `/interview/new`：岗位、难度、模式和关注点配置
- `/interview/[id]`：实时语音/文字多轮面试间
- `/report/[id]`：五维报告与逐题复盘
- `/history`：全部练习记录
- `/knowledge`：本地 RAG 知识库检索
- `/settings`：可视化模型与 API 配置、连接测试

## 本地运行

### 1. 启动 Next.js

```bash
node --version   # 需要 >= 24
pnpm install
cp .env.example .env.local
pnpm dev
```

打开 <http://localhost:3000>。不配置模型密钥时，系统使用可离线运行的 mock 提供方。

### 2. 配置模型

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

### 3. 启动实时语音

文字面试只需要 Next.js。完整实时语音链路由 Next.js 和独立的 Python Voice Gateway
两个进程组成：

```text
浏览器 SmallWebRTC
  -> Silero VAD
  -> 阿里云实时语音识别
  -> Next.js 回答接口与面试官回复
  -> CosyVoice 语音合成
  -> 浏览器播报
```

先确认 `uv` 已加入 `PATH`。保持 `pnpm dev` 运行，在第二个终端执行：

```powershell
./services/voice-gateway/scripts/run.ps1
```

脚本会创建 Python 3.12 虚拟环境并启动网关，默认监听 `http://127.0.0.1:7860`。
实时语音至少需要在根目录 `.env.local` 中配置：

```dotenv
VOICE_GATEWAY_URL=http://127.0.0.1:7860
VOICE_STT_PROVIDER=aliyun
VOICE_TTS_PROVIDER=cosyvoice

ALIYUN_NLS_REGION_ID=cn-shanghai
ALIYUN_NLS_APP_KEY=your-nls-app-key
ALIYUN_ACCESS_KEY_ID=your-ram-access-key-id
ALIYUN_ACCESS_KEY_SECRET=your-ram-access-key-secret

DASHSCOPE_API_KEY=your-dashscope-api-key
COSYVOICE_REGION=cn-beijing
COSYVOICE_MODEL=cosyvoice-v3-flash
COSYVOICE_VOICE=longanhuan_v3
```

`VOICE_TTS_PROVIDER` 默认使用百炼 CosyVoice；显式设置为 `aliyun` 时使用阿里云
NLS TTS 回退。所有凭证只保存在服务端，浏览器只访问同源的
`/api/speech/realtime/*` 代理接口。

当前前端采用手动开始回答模式：点击“开始回答”后开始采集音频、实时识别并提交最终转写。
麦克风默认优先选择名称匹配 `麦克风阵列 (Realtek(R) Audio)` 的设备，不存在时使用
第一个可用输入设备，也可以在面试间手动切换麦克风和扬声器。

完整配置和排查方式见[实时语音网关说明](services/voice-gateway/README.md)以及
[语音网关运行配置契约](docs/01-project/speech-gateway-runtime-config.md)。

> `/settings#speech` 目前仍通过旧的一句话识别接口测试阿里云基础配置，
> 不能用来验证实时网关、SmallWebRTC、CosyVoice 或面试官语音播报整条链路。

### 4. Docker 当前边界

`docker compose up --build` 当前只启动 Next.js 单机服务，适合离线文字演示和基础
接口验证。Compose 尚未包含 Python Voice Gateway 与 CosyVoice 配置，因此完整实时
语音仍需单独运行语音网关。

## 接口与测试

- 机器可读 OpenAPI：`GET /api/openapi`
- 健康检查：`GET /api/health`
- Vitest 单元与集成测试：`pnpm test`（本次核验为 31 个测试文件、248 项测试全部通过）
- 定向测试脚本：`pnpm test:contracts`、`pnpm test:db`、`pnpm test:rag`、`pnpm test:interview`、`pnpm test:report`、`pnpm test:llm`、`pnpm test:settings`、`pnpm test:speech`、`pnpm test:ui`
- Playwright 端到端测试：`pnpm test:e2e`，独立于 Vitest 套件
- 实时语音网关测试：位于 `services/voice-gateway/server/tests/`，通过 Python unittest 运行，不计入 `pnpm test`
- 类型检查：`pnpm typecheck`
- 生产构建：`pnpm build`

## 文档入口

项目结构解读与完整文档分类见 [docs/project-guide.md](docs/project-guide.md)。

- 项目设计与实现：[架构说明](docs/01-project/architecture.md)、[API 契约](docs/01-project/api-contract.md)、[产品需求与路线图](docs/01-project/product-requirements-and-roadmap.md)、[运行手册](docs/01-project/operations.md)、[语音网关配置](docs/01-project/speech-gateway-runtime-config.md)
- AI 与知识库：[知识库覆盖矩阵](docs/02-ai-and-knowledge/knowledge-coverage-matrix.md)、[RAG 检索评估](docs/02-ai-and-knowledge/rag-retrieval-evaluation.md)、[回答结构与范例](docs/02-ai-and-knowledge/answer-structure-and-examples.md)、[材料个性化设计](docs/02-ai-and-knowledge/materials-personalization-design.md)、[材料个性化标准](docs/02-ai-and-knowledge/materials-personalization-standards.md)
- 开发过程与验收：[开发整改历史](docs/03-development/development-history.md)、[测试记录](docs/03-development/testing-record.md)、[缺陷清单](docs/03-development/bug-list.md)、[合作开发手册](docs/03-development/team-collaboration.md)、[演示脚本](docs/03-development/demo-script.md)
- 正式设计说明书：[02 设计说明书.docx](docs/spec/02%20设计说明书.docx)
