# OfferLoop 运行、配置与外部服务手册

> 状态：当前有效的运维规范
> 更新时间：2026-12-11
> 适用范围：本地开发、单机演示、Docker 部署、真实模型联调和阿里云语音识别

本文档合并了原先分散在部署说明、真实模型联调检查表和阿里云语音接入说明中的内容。涉及产品能力边界时查看[产品需求与路线图](./product-requirements-and-roadmap.md)；涉及接口字段时查看[API 契约](./api-contract.md)。

## 1. 本地运行

环境要求：

- Node.js 24 或更高版本。
- pnpm 11。
- 默认使用 Node.js 内置 SQLite，不需要额外安装数据库服务。

安装与启动：

```powershell
node --version
pnpm install
Copy-Item .env.example .env.local
pnpm dev
```

打开 `http://127.0.0.1:3000`。不配置任何模型凭证时，系统使用可离线运行的 `mock` 提供方，能够完整演示面试、回答和报告流程；`mock` 模式不会生成伪追问，面试官会按状态机进入下一题或结束。

Node.js 当前可能打印 `node:sqlite` 实验特性提示，这是运行时提示，不影响本地演示。

## 2. 模型提供方配置

### 2.1 离线模式

```dotenv
LLM_PROVIDER=mock
```

离线模式使用本地规则引擎生成追问、报告和评分。它适合课堂演示、弱网环境和自动化测试，不依赖付费接口。

### 2.2 OpenAI-compatible 模式

```dotenv
LLM_PROVIDER=openai-compatible
LLM_WIRE_API=responses
LLM_BASE_URL=http://127.0.0.1:57321/v1
LLM_API_KEY=your-key
LLM_MODEL=deepseek-v4.1-flash
LLM_MAX_TOKENS=2400
LLM_TIMEOUT_MS=30000
```

`LLM_WIRE_API` 支持：

- `responses`：请求 `{baseUrl}/responses`，适用于 OpenCode Go 和兼容 Responses API 的服务。
- `chat-completions`：请求 `{baseUrl}/chat/completions`，适用于标准 OpenAI-compatible Chat Completions 服务。

OpenCode Go 的默认配置使用 `responses` 协议和 `deepseek-v4.1-flash`。若 `LLM_BASE_URL` 已经包含 `/responses` 或 `/chat/completions`，服务端会使用该完整地址。

也可以在 `/settings` 页面填写 Base URL、接口协议、模型、Token 上限和超时，并点击“测试连接”。设置页只返回密钥是否存在，不返回密钥原文；保存后写入本机 `.env.local`，需要重启服务才完全生效。

### 2.3 DeepSeek 官方 API

```dotenv
LLM_PROVIDER=deepseek
LLM_WIRE_API=responses
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=your-deepseek-api-key
LLM_MODEL=deepseek-flash
LLM_MAX_TOKENS=2400
LLM_TIMEOUT_MS=30000
```

DeepSeek 官方当前同时支持 Responses API 与 Chat Completions，官方模型为 `deepseek-flash` 和 `deepseek-v4-pro`，当前官方最大输出为 384K Token。选择 `deepseek` provider 时，配置页默认带出官方地址、`responses` 协议与 `deepseek-flash`；未填写 Base URL、模型或协议时，服务端也使用这组默认值。`LLM_MAX_TOKENS` 或设置页最大输出 Token 可填至 384000；需要自定义网关地址或第三方推理服务时仍使用 `openai-compatible` provider。

### 2.4 真实模型联调检查表

真实模型联调必须使用团队自己的 API Key，不能提交到仓库。

- [ ] 创建一场面试，首题正常返回。
- [ ] 提交三条技术方向和关键词明显不同的回答。
- [ ] 追问能体现回答中的技术关键词或缺失证据，而不是固定同一追问。
- [ ] 报告显示“AI 深度评估”。
- [ ] 五维分数完整，并能区分明显错误和明显完整的回答。
- [ ] 记录一次调用耗时和大致 Token/费用。
- [ ] 临时移除 Key，确认自动降级到规则引擎，已保存回答不丢失。

建议保留以下证据：

- 报告页面截图。
- 三条回答与对应追问截图。
- 已脱敏的兼容接口请求日志。
- 模型延迟和成本记录。

## 3. 阿里云语音识别

### 3.1 目标链路

```text
浏览器采集麦克风
  -> 浏览器编码为 16 kHz / 16 bit / 单声道 WAV
  -> POST /api/speech/transcribe
  -> 本机服务端获取并缓存 NLS Token
  -> 阿里云一句话识别 RESTful API
  -> 文本回填面试回答输入框
  -> 复用现有文字回答、追问和评分链路
```

AccessKey、NLS Token 和 AppKey 相关调用只存在于服务端。浏览器只上传音频，不接触长期凭证。默认仅接受本机转写请求，Docker 端口也只绑定 `127.0.0.1`。公网多用户部署必须先增加登录鉴权和限流，不能只把 `ALLOW_REMOTE_SPEECH` 设为 `true`。

### 3.2 为什么使用一句话识别

- 面试回答天然适合“录一段、转成一段文字”。
- 一次 HTTP 请求即可完成，不需要维护双向音频流、重连和分片状态机。
- 阿里云官方支持 PCM/WAV、单声道、16 bit、8 kHz 或 16 kHz，单次不超过 1 分钟。
- 转写结果可以直接复用现有文字回答提交接口和面试状态机。

### 3.3 阿里云准备

1. 登录阿里云并开通智能语音交互。
2. 在控制台创建项目，取得项目 AppKey。
3. 创建 RAM 用户并授予 `AliyunNLSSpeechServiceAccess`。若使用账号级 AccessKey，应限制使用范围，避免多人共享。
4. 确认 RAM 用户与 NLS 项目属于同一阿里云账号。
5. 在 RAM 用户“权限管理 → 个人权限”中确认已有 `AliyunNLSSpeechServiceAccess`；只创建 AccessKey 但未授权会返回 `No permission!`。
6. 打开 `/settings#speech`，填写地域、AppKey、AccessKey ID 和 AccessKey Secret。
7. 点击“测试语音链路”。测试会调用官方示例音频，验证 Token、权限、AppKey、模型和网络整条链路。
8. 保存后配置立即重新读取；若进程环境变量在外部覆盖同名配置，再重启 `pnpm dev`。

也可以手工写入 `.env.local`：

```dotenv
ALIYUN_NLS_REGION_ID=cn-shanghai
ALIYUN_NLS_APP_KEY=your-project-app-key
ALIYUN_ACCESS_KEY_ID=your-ram-access-key-id
ALIYUN_ACCESS_KEY_SECRET=your-ram-access-key-secret
```

不要把上述值提交到 Git、Dockerfile、前端环境变量或文档。

### 3.4 运行约束

- 音频格式：16 kHz、16 bit、单声道 WAV。
- 面试页在 55 秒自动停止录音，服务端仍强制校验 60 秒上限。
- 单文件服务端上限为 2.5 MB。
- NLS Token 按地域和 AccessKey ID 缓存，并在到期前刷新。
- AppKey 对应控制台项目中的语种和场景模型，请求参数不能随意切换模型。
- 原始音频仅在请求内存中转发给阿里云，不写入 SQLite。
- 麦克风默认优先选择 `麦克风阵列 (Realtek(R) Audio)`；设备名不同时可在输入区下方手动切换。

### 3.5 费用

阿里云价格会调整，以控制台为准。当前公开价格中，一句话识别约 3.50 元/千次；设置页一次“测试语音链路”也计费一次。新用户免费额度以开通页面为准。

### 3.6 手动实时语音发布顺序

手动实时语音同时依赖 Next.js 服务端和 Python Voice Gateway。旧 Voice Gateway 会忽略 `request_data.inputMode` 并继续按 `auto` 运行，因此不能先发布已经接受 `manual` 的 Next.js 服务端：

1. 先升级并重启所有 Voice Gateway 实例，确认新版网关已具备 `inputMode` 解析、`manual` 禁用自动 `user-turn` / `pause-turn` 的逻辑，且 `/internal/ready` 正常。
2. 网关全部就绪后，再部署开始接受 `manual` 的 Next.js 服务端；无法分批发布时，两者必须作为一个不可拆分版本同时上线。
3. 滚动发布期间只要仍有旧网关实例，Next.js 服务端就不得向公网流量开放 `manual`，也不能让页面开始请求 `manual`。
4. 服务端和网关验证完成后，前端接入 PR 才允许请求 `manual`。前端未接入时，现有客户端继续按缺省 `auto` 运行。

## 4. Docker 运行

```powershell
docker compose up --build
```

运行约定：

- 数据持久化到宿主机 `./data`。
- Docker 中的模型 Base URL 默认通过 `host.docker.internal:57321` 访问宿主机网关。
- Docker Compose 从项目根目录 `.env` 插值模型和语音变量；`.env` 已被 Git 忽略。
- 将 `LLM_API_KEY`、AppKey 和 AccessKey 通过私密环境注入，不写入镜像或 Git。
- Docker 默认只把端口发布到 `127.0.0.1`，语音转写接口也只允许本机访问。
- 若改成公网部署，应先完成身份认证、用户隔离和按用户限流。

`/settings` 是单机管理员功能，不应直接暴露在未经认证的公网服务中。

## 5. 生产与演示前检查

- `GET /api/health` 返回 `status=ok`。
- `GET /api/openapi` 可读取，领域路径和共享 Schema 一致。
- 完成一场面试后，`data/offerloop.db` 中会话、消息和报告均已落库。
- 重启服务后历史记录和报告仍然存在。
- 真实模型或语音不可用时，文字 mock 链路仍能完成演示。
- 若部署为公网多用户服务，必须先完成登录、`userId` 数据隔离、限流和成本控制。

## 6. 常见故障

### 模型连接失败

- 检查 `LLM_PROVIDER`、`LLM_WIRE_API`、Base URL 和模型名是否匹配。
- 检查 Base URL 是否已经包含 `/responses` 或 `/chat/completions`。
- 检查 API Key 是否有效、余额是否充足、网络或代理是否可达。
- 临时切回 `LLM_PROVIDER=mock` 恢复离线演示。

### 阿里云语音

| 现象 | 优先检查 |
| --- | --- |
| `SPEECH_NOT_CONFIGURED` | `.env.local` 是否完整，是否被外部环境变量覆盖 |
| `阿里云 Token 获取失败：No permission!` | RAM 用户“个人权限”中是否已授予 `AliyunNLSSpeechServiceAccess`，且授权范围包含当前资源 |
| `SPEECH_AUTH_FAILED` | AppKey 与 AccessKey 是否属于同账号，RAM 是否具备 NLS 权限 |
| 有音量但 `SPEECH_NO_SPEECH` | 控制台项目模型是否匹配中文普通话，是否靠近麦克风清晰说话 |
| `SPEECH_AUDIO_INVALID` | 浏览器是否输出 16 kHz 单声道 WAV，服务端是否收到损坏文件 |
| `SPEECH_RATE_LIMITED` | 是否超过阿里云并发或 QPS 限制 |
| `SPEECH_PROVIDER_ERROR` | 阿里云服务状态、网络、DNS、代理与防火墙 |

排查时记录接口返回的脱敏 `taskId`，不要记录 NLS Token 或 AccessKey Secret。

## 7. 已验证内容与当前限制

已验证：

- `pnpm build` 可以生成 standalone 构建产物。
- `docker compose config` 通过语法校验。
- `public/.gitkeep` 已补齐，Dockerfile 不会因 `public` 目录缺失而失败。
- 官方示例音频曾通过 RAM 用户 `offerloop-speech` 返回“北京的天气。”，实测约 915 ms。

当前限制：

- 本机 Docker Desktop daemon 未运行，因此尚未在本机完成镜像构建；Docker 可用后应执行一次 `docker compose up --build`。
- 真实麦克风权限拒绝、设备兼容和弱网重试尚未形成浏览器矩阵。
- 真实付费模型的质量、延迟和费用仍需团队使用自己的 Key 完成现场联调。
- 当前为单机 SQLite 模式，不支持多实例、备份恢复和数据库迁移回滚。

## 8. 官方资料

- 阿里云一句话识别 RESTful API：<https://help.aliyun.com/zh/isi/user-guide/restful-api-2>
- 获取 NLS Token：<https://help.aliyun.com/zh/isi/getting-started/obtain-an-access-token-1>
- 阿里云语音计费：<https://help.aliyun.com/zh/isi/product-overview/pricing>
