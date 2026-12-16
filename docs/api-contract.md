# OfferLoop API 契约

接口的运行时真源为 `src/contracts/` 下按领域拆分的 Zod Schema；调用方直接导入具体领域文件，在线机器可读入口为 `GET /api/openapi`。前端、后端和测试不得各自维护一份字段定义。

## 通用约定

- 请求和响应均为 `application/json`。
- 时间字段为 UTC ISO 8601 字符串。
- 错误统一为：

```json
{
  "error": {
    "code": "ROLE_NOT_FOUND",
    "message": "目标岗位不存在"
  }
}
```

- 回答提交必须携带 UUID 格式的 `clientMessageId`。同一会话重复提交相同 ID 时返回已保存结果，不重复推进题号。
- 同一会话同一时间只允许一个回答或一个报告生成任务持有处理锁；冲突返回 `409 SESSION_BUSY`。
- 分数范围统一为 `0-100`。

## 健康检查

`GET /api/health`

返回数据库连接、岗位数、题目数和当前模型提供方。

## 岗位

`GET /api/roles`

返回四个岗位：Java 后端、Web 前端、Python 算法、测试工程师。每个岗位包含能力项、面试关注点和建议时长。

## RAG 检索

`POST /api/knowledge/search`

```json
{
  "roleSlug": "java-backend",
  "query": "Spring 同类方法调用为什么事务失效",
  "limit": 3
}
```

返回带 `title`、`source`、`content`、`score` 的知识片段。此接口可用于现场验证 RAG，不要求模型密钥。

## 创建面试

`POST /api/interviews`

```json
{
  "roleSlug": "web-frontend",
  "difficulty": "mid",
  "mode": "practice",
  "questionCount": 5,
  "durationMinutes": 30,
  "focusAreas": ["性能优化", "React"],
  "materials": [
    {
      "kind": "resume",
      "title": "我的简历",
      "content": "负责中后台页面性能优化，首屏耗时下降约 40%。"
    },
    {
      "kind": "jd",
      "title": "目标岗位 JD",
      "content": "要求熟悉 React、性能优化与工程化。"
    }
  ]
}
```

`materials` 为可选字段，默认空数组，最多 3 条；每条 `kind` 取 `resume` / `jd` / `project` 之一，`title` 为 1～60 字符，`content` 为 1～20000 字符。不传 `materials` 时与未提供材料的行为一致。

返回完整会话，包含 `currentQuestion` 和第一条面试官消息。服务端会按岗位、难度和关注点选题，并保存 RAG 来源 ID。

## 获取面试

`GET /api/interviews/{id}`

返回会话、当前问题和按 `sequenceNo` 排序的完整消息流。

## 提交回答

`POST /api/interviews/{id}/answers`

```json
{
  "content": "我会先确认事件循环的任务顺序……",
  "inputMode": "voice",
  "clientMessageId": "1fc5b9e9-952d-4a08-93ed-96573e2e83ea"
}
```

`inputMode` 可为 `text` 或 `voice`。后者表示语音已由阿里云一句话识别转成文本；回答接口不接收也不保存原始音频。

响应包含：

- `candidateMessage`：已保存的学生回答。
- `interviewerMessage`：追问、过渡或结束语。
- `currentQuestionIndex`、`progress`、`isComplete`。
- `usedFollowUp`：本条面试官消息是否属于追问。
- `nextQuestion`：服务端规范化的下一题；题目不会依赖模型自由文本。
- 超过 `durationMinutes` 后返回 `409 SESSION_TIME_EXPIRED`，前端应停止输入并生成报告。

回答写入采用两阶段事务：先保存学生回答并获取处理锁，再调用模型生成反馈，最后以会话版本号条件提交追问或下一题。进程中断后，相同 `clientMessageId` 可以安全重试。

## 生成报告

`POST /api/interviews/{id}/finish`

至少保存一条学生回答后调用。服务端一次性生成：

- 五维评分：技术正确性、知识深度、逻辑严谨性、表达沟通、岗位匹配度。
- 总体总结、亮点、不足和下一步行动计划。
- 每道题的原文、评分、改进建议、参考要点和 `turns` 消息引用。
- 每道题命中的岗位知识标题、来源文件和片段摘要。
- `completion`：`all_questions | manual | timeout`、已答题数和总题数。

重复调用返回同一持久化报告。

结束任务同样使用处理令牌和版本号。报告、会话分数、完成时间和报告快照在同一事务中提交，避免并发结束或回答插入造成不一致。

## 获取报告

`GET /api/interviews/{id}/report`

尚未生成时返回 `404 REPORT_NOT_FOUND`。

## 成长面板

`GET /api/dashboard`

返回完成次数、累计练习分钟、平均分、得分趋势、五维均分、最近会话和建议岗位。无历史数据时 `hasHistory=false`，避免把“未练习”误展示成 0 分能力。

统计聚合直接使用全量 SQL `COUNT/SUM`，最近会话列表才限制条数。

## 模型设置

`GET /api/settings`

返回脱敏后的提供方、Base URL、模型、Token 上限、超时和语音语言，以及 `hasApiKey`。接口不会返回 API Key 原文。OpenCode Go 默认使用 `responses` 协议和 2400 Token 输出上限，避免结构化报告被截断。

`PUT /api/settings`

保存到本机 `.env.local`，返回 `restartRequired=true`。单机模式允许通过页面配置；公网多用户部署应关闭这类写入能力并使用服务端密钥管理。

`POST /api/settings/test`

使用表单当前值临时测试 OpenAI-compatible 连接。`wireApi=responses` 时请求 `/responses`，`wireApi=chat-completions` 时请求 `/chat/completions`。测试不会保存密钥。

## 阿里云语音设置

`GET /api/speech/settings`

返回脱敏后的语音提供方、地域、AppKey 尾号和三项凭证是否已配置。响应不会返回 AppKey 或 AccessKey 原文。该接口只允许本机访问。

`PUT /api/speech/settings`

```json
{
  "regionId": "cn-shanghai",
  "appKey": "控制台项目 AppKey",
  "accessKeyId": "RAM 用户的 AccessKey ID",
  "accessKeySecret": "RAM 用户的 AccessKey Secret",
  "clearCredentials": false
}
```

配置写入 `.env.local`，下一次请求即重新读取。已经保存的字段可在后续保存时留空。`clearCredentials=true` 会清除 AppKey 与 AccessKey。

`POST /api/speech/settings/test`

请求体同 `PUT`。服务端获取 Token，并使用阿里云官方示例音频执行一次真实一句话识别。返回 `ok`、端到端耗时和可操作错误；测试不会保存配置。

## 实时语音会话

`POST /api/speech/realtime/sessions`

请求体：

```json
{
  "interviewId": "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06"
}
```

成功返回 `201`。会话只允许绑定进行中的面试；同一场面试同时只能存在一个实时语音会话。

```json
{
  "sessionId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
  "interviewId": "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06",
  "transport": "small-webrtc",
  "offerUrl": "/api/speech/realtime/sessions/8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2/offer",
  "expiresAt": "2026-12-16T12:00:00.000Z"
}
```

浏览器只使用同源 `offerUrl` 协商 SmallWebRTC，不直接访问 Python Voice Gateway，也不接触阿里云 AccessKey、AppKey 或 `DASHSCOPE_API_KEY`。网关地址、提供方、模型和语速等运行配置留在服务端。

服务端运行配置的默认契约为：

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `transport` | `small-webrtc` | 浏览器只访问 Next.js 同源代理 |
| `sttProvider` | `aliyun` | 阿里云实时语音识别 |
| `ttsProvider` | `cosyvoice` | 面试官语音合成提供方 |
| `ttsModel` | `cosyvoice-v3-flash` | CosyVoice 模型 |
| `ttsVoice` | `longanhuan_v3` | 欢脱元气女声 |
| `sampleRate` | `24000` | PCM 输出采样率 |

`ttsProvider=aliyun` 是显式回退配置，使用 NLS `aiyu`；不是前端可切换的模式。配置或密钥变化只由服务端处理。

实时语音使用 RTVI 自定义消息。Voice Gateway 在一轮用户回答停止并聚合后向页面发送：

```json
{
  "type": "offerloop.user-turn",
  "turnId": "voice-1",
  "text": "我会先用唯一键保证幂等，再检查事务边界。",
  "timestamp": "2026-12-16T11:00:00.000Z"
}
```

页面调用正式回答接口保存该文本并获得真实面试官回复，再通过当前 RTVI 连接发送：

```json
{
  "type": "offerloop.speak",
  "data": {
    "text": "你会怎么处理消费失败后的重试？"
  }
}
```

`turnId` 在单次语音会话中唯一，用于避免重复提交。页面断开、会话过期或面试结束时，服务端取消当前合成并关闭实时识别与语音会话。

## 已弃用：语音转写

`POST /api/speech/transcribe`

该接口已标记为弃用，兼容期内保留，正式面试页面不再调用。实时语音改用 `POST /api/speech/realtime/sessions` 建立持续会话。

请求体为 `audio/wav`（也接受 `application/octet-stream`）的 16 kHz、16 bit、单声道 WAV 二进制，单次不超过 60 秒（面试页自动在 55 秒停止）。浏览器不接触 AccessKey 或 NLS Token。默认只允许本机访问。

成功响应：

```json
{
  "text": "我先说明结论，再解释缓存一致性的取舍。",
  "provider": "aliyun",
  "durationMs": 8420,
  "taskId": "cf7b0c5339244ee29cd4e43fb97f****"
}
```

常见错误：

- `403 SPEECH_LOCAL_ONLY`：非本机访问计费接口。
- `413 SPEECH_AUDIO_TOO_LARGE`：超过 2.5 MB 或 60 秒上限。
- `503 SPEECH_NOT_CONFIGURED`：尚未配置阿里云语音。
- `415 SPEECH_AUDIO_INVALID`：WAV 格式、采样率或声道不符合要求。
- `422 SPEECH_NO_SPEECH`：录音有效但阿里云没有识别出文字。
- `429 SPEECH_RATE_LIMITED`：阿里云限流。
- `502 SPEECH_AUTH_FAILED`：AppKey 与 AccessKey 不匹配或权限不足。
- `504 SPEECH_PROVIDER_TIMEOUT`：阿里云鉴权或识别超时。

## 模型提供方

- 默认 `LLM_PROVIDER=mock`：面试追问、报告和评分由本地规则引擎生成，可离线演示。
- `LLM_PROVIDER=openai-compatible` 且配置 `LLM_API_KEY` 后，追问与评估使用兼容 Responses 或 Chat Completions 的真实模型，具体由 `LLM_WIRE_API` 决定。
- 模型输出必须通过 Zod 校验。模型失败时自动回退规则引擎，已保存回答不会丢失。
