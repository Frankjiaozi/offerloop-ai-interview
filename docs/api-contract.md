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

## Dashboard

`GET /api/dashboard`

返回聚合统计、最近面试、分数趋势、五维平均分、推荐岗位和可选维度趋势：

- `dimensionTrend`：可选，旧服务可以省略；新服务返回最近最多 8 场已完成面试的五维分数。
- 每场包含 `sessionId`、`completedAt` 和 `dimensions`。
- `dimensions` 必须恰好 5 项，`key` 覆盖 `technical`、`depth`、`logic`、`communication`、`roleFit` 且不能重复，`score` 为 0～100。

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

## 材料导入

`POST /api/materials/import`

`multipart/form-data`，当前仅支持简历导入：

- `kind`：必填，当前仅允许 `resume`。
- `file`：必填，单个 `.pdf` 或 `.docx` 文件。

限制（冻结值见 `src/contracts/materials.ts` 的 `MATERIAL_IMPORT_LIMITS`）：

- 文件不超过 10 MB（10,485,760 字节）；
- PDF 不超过 30 页；
- 提取正文 1～20000 字符，超过上限返回 `MATERIAL_IMPORT_CONTENT_TOO_LONG`，**不静默截断**；
- 解析超时 10 秒；
- 限制异常压缩与资源消耗：展开后总大小 ≤50 MB、压缩比 ≤100、归档条目 ≤256。

服务端不信任客户端扩展名或 MIME，必须按文件真实内容校验格式（文本型 PDF 与 DOCX）；首版不做 OCR、不解析 `.doc`、不解密密码保护 PDF。原始文件不持久化，解析结束后只返回可回填草稿的标题与正文；整体材料仍受创建面试时最多 3 条的限制。

成功响应：

```json
{
  "material": {
    "kind": "resume",
    "title": "后端开发实习简历",
    "content": "教育经历……项目经历……"
  },
  "meta": {
    "format": "pdf",
    "fileName": "后端开发实习简历.pdf",
    "pageCount": 2,
    "characterCount": 1234
  }
}
```

`material` 复用 `CandidateMaterialInputSchema` 的 `title`（1～60 字符）与 `content`（1～20000 字符）约束；`title` 默认由文件名去掉扩展名生成，前端必须允许用户修改。DOCX 不提供页数，`pageCount` 固定为 `null`。

`characterCount` 以服务端清洗、规范化后的最终正文长度为准，必须等于最终返回的 `material.content` 字符数；若清洗后正文为空，不返回成功响应，按 `MATERIAL_IMPORT_NO_TEXT_LAYER`（422）处理。

错误码：

| 错误码 | HTTP | 含义 |
| --- | --- | --- |
| `MATERIAL_IMPORT_FORMAT_UNSUPPORTED` | 415 | 非 PDF/DOCX 或声明格式不受支持 |
| `MATERIAL_IMPORT_FILE_TOO_LARGE` | 413 | 文件超过 10 MB |
| `MATERIAL_IMPORT_PDF_TOO_MANY_PAGES` | 422 | PDF 超过 30 页 |
| `MATERIAL_IMPORT_FILE_CORRUPTED` | 422 | 文件损坏或无法按 PDF/DOCX 解析 |
| `MATERIAL_IMPORT_PDF_ENCRYPTED` | 422 | 密码保护的 PDF |
| `MATERIAL_IMPORT_NO_TEXT_LAYER` | 422 | 未提取到可用正文（如扫描件/图片 PDF） |
| `MATERIAL_IMPORT_CONTENT_TOO_LONG` | 422 | 提取正文超过 20000 字符 |
| `MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED` | 422 | 压缩展开或资源占用超限 |
| `MATERIAL_IMPORT_TIMEOUT` | 504 | 解析超时 |

参数校验失败统一复用通用 `VALIDATION_ERROR`（422），**不占用**上述 9 个 `MATERIAL_IMPORT_*` 错误码（口径常量见 `src/contracts/materials.ts` 的 `MATERIAL_IMPORT_VALIDATION_ERROR`），包括但不限于：

- 缺少 `kind`，或 `kind` 非 `resume`（如 `jd`、`project`）；
- 缺少 `file`，或 `file` 不是单个上传文件；
- multipart 字段名或结构错误（如字段名不是 `kind` / `file`、`file` 传成多值或非文件字段）；
- 上传文件元数据不合法（如 `fileName` 为空或超过 255 字符）。

参数校验错误响应在 `details` 中携带字段级错误（`z.treeifyError` 结构）。上述 9 个 `MATERIAL_IMPORT_*` 错误码仅用于参数校验通过后的文件格式、解析、资源限制与超时失败；其中文件实际字节数超过 10 MB 按 `MATERIAL_IMPORT_FILE_TOO_LARGE`（413）返回，不归入参数校验 422。所有错误统一走 `src/server/errors.ts` 的 `AppError`，响应格式与其他接口一致。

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

契约冻结的会话可选字段：

- `pausedAt`：当前仍在进行中的暂停起点；未暂停时为 `null`。面试进入 `completed` 或 `abandoned` 后必须为 `null`；为支持契约先于实现发布，旧服务可以省略该字段。
- `pausedDurationMs`：已经完成的暂停累计毫秒数，**不包含当前正在进行的暂停**。恢复时由服务端一次性加上 `now - pausedAt`；新服务在无历史暂停时返回 `0`，旧服务可以省略。

暂停期间 `elapsedSeconds` 与 `deadlineAt` 以 `pausedAt` 为有效时间点冻结；恢复时把本次暂停时长计入 `pausedDurationMs` 后，从当前剩余时间继续。

## 暂停或继续面试

`POST /api/interviews/{id}/pause`

```json
{
  "paused": true
}
```

请求是幂等的，响应为更新后的 `InterviewSession`。最终报告的 `elapsedSeconds` 只累计有效作答时间，不包含暂停时长。

暂停中允许调用 `POST /api/interviews/{id}/finish`，不要求先恢复面试。成功结束后面试进入 `completed`、`pausedAt` 必须为 `null`；正在进行中的那次暂停不补计入 `pausedDurationMs`，有效作答时长停留在暂停起点，报告基于已保存回答生成。

错误契约如下：

| 错误码 | HTTP | 触发条件 |
| --- | --- | --- |
| `SESSION_FINISHED` | 409 | `POST /api/interviews/{id}/pause` 时面试已是 `completed` 或 `abandoned` |
| `SESSION_BUSY` | 409 | `POST /api/interviews/{id}/pause` 时回答处理锁或报告生成锁尚未释放 |
| `SESSION_PAUSED` | 409 | 面试处于暂停状态时调用 `POST /api/interviews/{id}/answers` |

暂停接口自身不返回 `SESSION_PAUSED`；它负责暂停/恢复。回答接口在暂停期间不接受新回答，必须先恢复面试。`POST /api/interviews/{id}/pause` 的 409 OpenAPI 描述同时列出 `SESSION_FINISHED` 与 `SESSION_BUSY`，回答接口的 409 描述包含 `SESSION_PAUSED`。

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

返回脱敏后的提供方、Base URL、模型、Token 上限、超时和语音语言，以及 `hasApiKey`。接口不会返回 API Key 原文。`provider` 支持 `mock`、`openai-compatible` 和 `deepseek`。OpenCode Go 默认使用 `responses` 协议和 2400 Token 输出上限；DeepSeek 官方 provider 默认使用 `responses`、`https://api.deepseek.com` 和 `deepseek-flash`。`maxTokens` 可配置范围为 128～384000，对应 DeepSeek 官方当前模型最大输出 384K。

`PUT /api/settings`

保存到本机 `.env.local`，返回 `restartRequired=true`。单机模式允许通过页面配置；公网多用户部署应关闭这类写入能力并使用服务端密钥管理。

`POST /api/settings/test`

使用表单当前值临时测试非 mock 模型提供方连接。`wireApi=responses` 时请求 `/responses`，`wireApi=chat-completions` 时请求 `/chat/completions`。测试不会保存密钥。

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

### 创建会话

`POST /api/speech/realtime/sessions`

请求体：

```json
{
  "interviewId": "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06",
  "inputMode": "manual"
}
```

成功返回 `201`。创建时会校验本机访问、面试存在且处于 `in_progress`；同一场面试同一时间只能有一个活跃的实时语音会话。

```json
{
  "sessionId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
  "interviewId": "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06",
  "transport": "small-webrtc",
  "inputMode": "manual",
  "offerUrl": "/api/speech/realtime/sessions/8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2/offer",
  "expiresAt": "2026-12-16T12:00:00.000Z"
}
```

`inputMode` 可选，取值为 `auto` 或 `manual`，省略时为 `auto`；响应返回创建会话时选定的模式。旧服务省略响应字段时，前端必须按 `auto` 处理。输入模式在会话创建后固定，同一会话断线重连继续使用原模式；切换模式必须先释放旧会话再重新创建。非法值返回 `422 VOICE_SESSION_INVALID`。

契约合并不代表运行时已经支持 `manual`。在 Next.js 服务端和 Voice Gateway 完成手动模式实现前，服务端收到 `inputMode="manual"` 必须明确返回 `422 VOICE_SESSION_INVALID`，不得静默降级为 `auto`；省略 `inputMode` 的现有客户端仍按 `auto` 运行。实现完成后也必须先按“服务端和网关 -> 前端接入”的顺序启用 `manual`。

`offerUrl` 必须是 `/api/speech/realtime/sessions/{sessionId}/offer`，且其中的 UUID 必须与同一响应里的 `sessionId` 严格一致。`expiresAt` 由服务端设置，最晚不晚于绑定面试的 `deadlineAt`。

生命周期规则：

1. 短暂网络或 WebRTC 中断在 `expiresAt` 前不会释放会话；页面可在恢复后继续用同一 `offerUrl` 重连。只有显式 `DELETE`、`expiresAt` 到期、绑定面试结束，或服务端确认心跳超过宽限时间后主动释放，会话才失效；释放时服务端取消当前 TTS 并关闭实时识别连接。
2. 同一标签页刷新或短暂断线时，先从 `sessionStorage` 取回原 `sessionId` 与 `offerUrl` 继续请求，不重新创建会话。
3. 同一面试已有活跃会话时，再次创建返回 `409 VOICE_SESSION_ACTIVE`，响应 `details` 给出已有 `sessionId` 和 `expiresAt`，不会静默复用或自动接管。
4. 页面收到 `409 VOICE_SESSION_ACTIVE` 时：若 `sessionStorage` 中存在本次面试且未过期的会话，直接复用该会话；若没有，页面展示已有会话的过期时间，仅在用户确认“结束旧会话并重新连接”后调用 `DELETE`，成功后重新创建。不得后台自动释放旧会话。
5. 面试已结束或不在 `in_progress` 时返回 `409 SESSION_FINISHED`，与“已有语音会话”的 `VOICE_SESSION_ACTIVE` 明确区分。

`DELETE /api/speech/realtime/sessions/{sessionId}`

显式释放当前语音会话并取消播报、识别与 WebRTC 连接，返回 `204`。会话已过期或不存在时同样幂等返回 `204`。该接口同样要求本机访问。

### 输入模式与提交责任

`inputMode="auto"` 是现有默认模式：浏览器可以保持麦克风开启，网关在 VAD 停说后等待提交窗口，并通过 `offerloop.user-turn` 把最终文本和 `turnId` 交给页面。原有自动模式规则保持不变。

`inputMode="manual"` 用于“点击开始回答、编辑草稿、点击回答完毕提交”的流程：

1. 麦克风默认关闭。页面点击“开始回答”后自行启用采集并开始接收实时转写；点击“回答完毕”后立即关闭麦克风，不等待网关停说计时。
2. 网关继续通过标准 RTVI `user-transcription` 消息发送实时识别的 interim / final 结果。`final=true` 只表示当前 STT 句子片段结束，不代表整轮回答或 REST 提交结束。
3. 页面拥有本轮回答草稿。多句转写必须按顺序累计，后面的句子不能覆盖前面已经确认的片段；用户用键盘修改后的内容优先于识别结果。点击“回答完毕”后，页面丢弃该轮迟到的转写事件，不能再改动已提交文本。
4. 页面点击“回答完毕”后直接调用 `POST /api/interviews/{id}/answers`，以 `inputMode: "voice"` 提交当前编辑后的草稿。首次真正向 REST 接口发送当前草稿时生成一个 UUID `turnId`，作为回答接口的 `clientMessageId`。若请求可能已经到达服务端（网络中断、超时、响应无法解析、5xx 或其他结果未知），页面必须保持该轮文本不可编辑，并使用同一文本和同一 `turnId` 重试；服务端收到重复的 `clientMessageId` 时返回首次已落库的回答与面试官回复，不得拿新文本覆盖旧记录。只有本地校验失败，或服务端返回契约明确保证尚未落库的确定性校验失败（例如 `422` 参数校验）时，页面才可重新开放草稿编辑；若文本发生变化，下一次实际发送使用新的 UUID `turnId`，文本未变化时可继续使用原 `turnId`。
5. 保存成功后，页面发送 `offerloop.speak` 以及接收 `offerloop.playback` 时，`replyToTurnId` 使用上述页面生成的 `turnId`。它会关联本轮回答与后续面试官播报。
6. 手动模式网关不得自动发送 `offerloop.user-turn`，也不得自动调用回答接口。手动模式不使用 `offerloop.pause-turn`；该消息只保留给 `auto` 模式的停说窗口控制。
7. 空白、不足 2 字、超过 5000 字、暂停中提交或接口失败的校验与提示仍以回答接口契约为准。本地校验失败或契约明确未落库的确定性校验失败不创建回答记录，可按第 4 条重新编辑；结果未知的失败不得改变文本或 `turnId`。

手动模式不新增“开始回答”或“回答完毕”RTVI 消息；这两个动作由页面本地控制麦克风、草稿和 REST 提交。`inputMode` 只改变回答结束由谁判定和谁提交，不改变 STT/TTS 提供方、面试官播报打断或整场暂停协议。

### 同源 offer 与 ICE 代理

浏览器只访问同源代理，不直接连接 Python Voice Gateway，也不接触网关地址、AppKey、AccessKey 或 `DASHSCOPE_API_KEY`。网关地址、提供方、模型和语速等运行配置留在服务端。

`POST /api/speech/realtime/sessions/{sessionId}/offer`

提交 SmallWebRTC SDP offer：

```json
{
  "sdp": "v=0...",
  "type": "offer",
  "pc_id": null,
  "restart_pc": false
}
```

Next.js 服务端向内部 Voice Gateway `POST /api/offer` 转发时，必须在 `request_data` 中同时携带创建会话时固定的会话标识和输入模式：

```json
{
  "sdp": "v=0...",
  "type": "offer",
  "pc_id": null,
  "restart_pc": false,
  "request_data": {
    "offerloopSessionId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
    "inputMode": "manual"
  }
}
```

`request_data.offerloopSessionId` 必须等于服务端会话记录里的 `sessionId`，`request_data.inputMode` 必须等于该会话创建时固定在服务端记录中的模式，不能由当前 offer 请求或浏览器提交的值决定；页面可在 `sessionStorage` 缓存同一模式以复用原会话。同一会话的重连、重发 offer 或 `restart_pc=true` 必须继续使用同一个 `inputMode`，不能让浏览器在 offer 中重新指定。新服务端始终显式发送该字段；旧服务端未发送时，Voice Gateway 必须按 `auto` 兼容。`request_data` 是 Next.js 服务端与 Voice Gateway 之间的内部字段，不属于浏览器可写的公开 offer 请求，也不应出现在 OpenAPI 或同源代理响应中。

成功返回 `200`，响应只包含 SDP answer 与连接标识：

```json
{
  "sdp": "v=0...",
  "type": "answer",
  "pc_id": "pc-1"
}
```

`PATCH /api/speech/realtime/sessions/{sessionId}/offer`

提交 ICE candidate：

```json
{
  "pc_id": "pc-1",
  "candidates": [
    {
      "candidate": "candidate:1 1 udp 1 127.0.0.1 9000 typ host",
      "sdp_mid": "0",
      "sdp_mline_index": 0
    }
  ]
}
```

成功返回 `200`：`{"status":"success"}`。

两个代理方法都必须：

1. 调用与创建接口相同的本机访问控制。
2. 按 `sessionId` 查找服务端会话，不能使用请求中的其他会话或 interview ID 替换绑定关系。
3. 校验会话未过期，并再次读取其绑定的 `interviewId`，确认面试仍存在且处于 `in_progress`。
4. 只在服务端向网关转发请求；响应中不得出现网关地址或密钥。

### 运行配置

服务端默认运行配置为：

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `transport` | `small-webrtc` | 浏览器只访问 Next.js 同源代理 |
| `sttProvider` | `aliyun` | 阿里云实时语音识别 |
| `ttsProvider` | `cosyvoice` | 面试官语音合成提供方 |
| `ttsModel` | `cosyvoice-v3-flash` | CosyVoice 模型 |
| `ttsVoice` | `longanhuan_v3` | 欢脱元气女声 |
| `sampleRate` | `24000` | PCM 输出采样率 |

这些配置不通过 API 返回，修改默认配置不构成对外字段变更。音色是否符合面试情境由产品确认；当前默认值为 `longanhuan_v3`。`ttsProvider=aliyun` 是显式回退配置，使用 NLS `aiyu`；不是前端可切换的模式。配置或密钥变化只由服务端处理。

### 实时语音消息

实时语音使用 RTVI 自定义消息。以下 `offerloop.user-turn` 只用于 `inputMode="auto"`：Voice Gateway 在一轮用户回答停止并聚合后向页面发送：

```json
{
  "type": "offerloop.user-turn",
  "turnId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
  "text": "我会先用唯一键保证幂等，再检查事务边界。",
  "timestamp": "2026-12-16T11:00:00.000Z"
}
```

`timestamp` 是可选的 UTC ISO 8601 时间，必须带时区偏移；Pipecat 当前使用毫秒精度格式，例如 `2026-12-16T11:00:00.000+00:00`。

`turnId` 必须是 UUID。自动模式下页面直接把它作为 `POST /api/interviews/{id}/answers` 的 `clientMessageId`，并以 `inputMode: "voice"` 提交；重试同一回合必须复用同一个 `turnId`，不再生成新的幂等键。`text` 与回答接口保持一致，trim 后长度为 2～5000 个字符；聚合结果不足 2 个字符时，网关不发送该 `user-turn`。`inputMode="manual"` 时网关不得发送该消息，提交键由页面按上一节的手动模式规则生成。

页面调用正式回答接口保存该文本并获得真实面试官回复，再通过当前 RTVI 连接发送：

```json
{
  "type": "offerloop.speak",
  "data": {
    "utteranceId": "5d9f3472-15f1-489f-a2a6-83bb9f243fa8",
    "replyToTurnId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
    "text": "你会怎么处理消费失败后的重试？"
  }
}
```

`utteranceId` 必须直接使用待播报的 `InterviewMessage.id`（非空字符串，最长 128 字符），在单次语音会话内保持稳定。`replyToTurnId` 对应触发本次回复的用户 `turnId`：自动模式使用 `offerloop.user-turn.turnId`，手动模式使用页面首次提交时生成的 UUID；开场白没有对应用户回合，因此省略该字段。

同一 `utteranceId` 的去重与重试规则：

1. 正在排队或播放中的重复 `speak` 直接忽略，不产生新的状态事件。
2. 已经 `completed`、因用户打断/新回合/会话释放而结束，或因 `stale-turn` 被拒后，迟到的重复 `speak` 也直接忽略，不重新播放。
3. 唯一例外是上一条为 `interrupted` 且 `reason="connection-lost"`：页面在同一会话重连后可按原 `utteranceId` 重试播放；重试期间再次收到重复 `speak` 仍忽略。其他重复投递不得重播。

V1 采用“一条面试官消息一条 `speak`”的规则，不支持客户端分段。单条 `text` 必须与完整的面试官消息一致且不超过 5000 字符；超过上限时页面不得静默截断或拆分发送，应记录协议错误并保留文字消息。如果后续需要长文本分段，必须通过新契约版本增加明确的 `segmentIndex`、`segmentCount` 和缺段处理规则。

自动模式下，页面收到新的 `user-turn` 后不再为旧回合提交新的播报；新回合开始、用户开口或会话结束时，网关立即取消旧播报并按以下状态事件报告结果。手动模式使用页面生成的 `turnId` 遵循相同的新回合、打断和会话结束规则。

### 暂停消息

页面通过 RTVI client message 发送暂停命令：

```json
{
  "type": "offerloop.pause-turn",
  "data": {
    "paused": true
  }
}
```

`offerloop.pause-turn` 只用于 `inputMode="auto"`，冻结当前回答停说后的自动提交窗口；恢复时必须重新等待完整窗口，用户再次开口也会取消冻结。它不调用 REST API，也不改变服务端面试状态或计时。`inputMode="manual"` 没有自动提交窗口，页面不得使用该消息充当录音锁；网关收到后应忽略当前会话里的停说窗口控制。它不能用于整场面试暂停。

`offerloop.pause-interview` 使用相同 `data.paused` 结构，请求语音网关冻结回合窗口、关闭实时播报并冻结网关侧语音计时；恢复后从被暂停的当前语句开头重播。它同样只是语音运行时控制消息。

整场暂停对两种输入模式都生效。手动模式下进入暂停时页面必须立刻停止采集并丢弃暂停后的迟到转写；恢复后页面必须保持麦克风关闭，只有用户再次明确点击“开始回答”才能重新采集，不能因恢复会话自动开麦。尚未提交的草稿可以保留供用户编辑。

整场面试暂停有两个协作面，但只有一个持久化真源：

1. `POST /api/interviews/{id}/pause` 是面试状态、有效作答时间和回答校验的唯一真源。
2. 页面发起整场暂停时，必须调用该 REST API，并在实时语音已连接时发送 `offerloop.pause-interview`，让麦克风与面试官播报立即停下来。前端允许先发 RTVI 消息以降低音频延迟，但若 API 失败必须反向发送 RTVI 恢复本地播报/采集，不能把页面停在“已暂停”。
3. 恢复时以 API 成功返回 `pausedAt=null` 为准，再向已连接网关发送 `offerloop.pause-interview { paused: false }`；页面刷新、断线重连或没有实时语音连接时只需恢复 API 状态，并在后续连接建立时按会话当前的 `pausedAt` 同步网关。
4. **仅发送任一 RTVI 暂停消息不会改变会话的 `pausedAt`、`elapsedSeconds`、`deadlineAt`，也不会让回答接口解除或进入 `SESSION_PAUSED`。** 因此不能只发 RTVI 消息来暂停整场面试。

### 播报状态事件

网关通过 RTVI server message 发送 `offerloop.playback`，用于关联播放结果和 E2E 断言：

```json
{
  "type": "offerloop.playback",
  "utteranceId": "5d9f3472-15f1-489f-a2a6-83bb9f243fa8",
  "replyToTurnId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
  "state": "interrupted",
  "reason": "user-speech",
  "timestamp": "2026-12-16T11:00:02.000+00:00"
}
```

状态与因果关系：

1. `started` 表示网关已开始向输出媒体队列提交该 `utteranceId` 的音频，不携带 `reason`；每个成功开始的可播放尝试只能进入 `completed` 或 `interrupted` 之一。
2. `completed` 表示该消息的全部音频已从网关合成并提交到输出队列，网关不会再为该 `utteranceId` 合成或提交新音频，不携带 `reason`。
3. `interrupted` 仅可在以下原因出现：`user-speech`、`new-turn`、`session-released`、`session-expired`、`connection-lost`、`session-paused`。网关必须先停止该 `utteranceId` 的 TTS、取消媒体队列中的后续帧，再发送 `interrupted`；发送后不得再向浏览器输出该 `utteranceId` 的音频帧。
4. 尚未开始播放就被拒绝的消息只发送 `discarded`，原因仅允许 `stale-turn`、`session-released`、`session-expired`、`session-paused`，且此前不得出现该尝试的 `started`。
5. `started`/`completed` 不得携带 `reason`；`interrupted`/`discarded` 必须携带 `reason`。状态与原因的合法组合由判别联合 Schema 强制。
6. 页面收到新回合后不再为旧回合发送播报；旧请求失败或网络迟到时也不能覆盖新回合。浏览器收到 `interrupted` 后必须把它作为终态，立即中止并清空该 `utteranceId` 的本地播放队列，不得恢复残留缓冲。
7. 在会话仍连接时，`session-released` 和 `session-expired` 终态必须先发送，再关闭 WebRTC。由 `connection-lost` 导致的中断无法在原连接上送达，网关记录待发终态，并在同一会话重连后、接受任何新 `speak` 之前重新发送。

E2E 用例通过 `offerloop.playback` 断言：旧回合被替换时没有新的 `started`；已开始的旧音频收到 `interrupted` 后网关不再提交该 `utteranceId` 的音频，浏览器端不再恢复该音频队列；正常播放最终收到 `completed`。状态事件证明网关状态与浏览器队列状态，不等同于测量扬声器物理余振或硬件缓冲；若产品要求声学层面的静音验收，应另行记录输出设备音频并设置可接受误差。

### 错误码

- `403 SPEECH_LOCAL_ONLY`：创建、offer、ICE 和释放接口都只允许本机访问。
- `404 SESSION_NOT_FOUND`：创建时绑定的面试不存在。
- `404 VOICE_SESSION_NOT_FOUND`：offer、ICE 使用的 `sessionId` 不存在或已释放。
- `409 SESSION_FINISHED`：绑定的面试已结束或不在进行中。
- `409 VOICE_SESSION_ACTIVE`：同一面试已有活跃语音会话，重复创建被拒绝；`details` 返回已有 `sessionId` 和 `expiresAt`。
- `410 VOICE_SESSION_EXPIRED`：会话已超过 `expiresAt`；前端应释放后重新创建。
- `422 VOICE_SESSION_INVALID`：sessionId 或会话请求参数非法。
- `422 VOICE_OFFER_INVALID`：SDP offer 结构或类型非法。
- `422 VOICE_ICE_INVALID`：ICE candidate 结构非法。
- `502 VOICE_GATEWAY_UNAVAILABLE`：服务端无法连接或代理到语音网关。
- `503 SPEECH_NOT_CONFIGURED`：实时语音所需服务端凭证或提供方未配置。

仅开发环境可以设置 `ALLOW_REMOTE_SPEECH=true` 放宽本机限制；公网部署必须另行增加登录鉴权、会话归属校验和限流，不能依赖该开发开关。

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

- 默认 `LLM_PROVIDER=mock`：报告和评分继续由本地规则生成；面试官采用保守策略进入下一题或结束，不生成语义追问。离线模式只验证基础流程，不模拟模型判断。
- `LLM_PROVIDER=openai-compatible` 且配置 `LLM_API_KEY` 后，追问决策、口语回复和评估使用兼容 Responses 或 Chat Completions 的真实模型，具体由 `LLM_WIRE_API` 决定。
- `LLM_PROVIDER=deepseek` 且配置 `LLM_API_KEY` 后，使用 DeepSeek 官方 API。官方默认配置为 `responses`、`https://api.deepseek.com` 和 `deepseek-flash`，也支持 `chat-completions` 与当前官方模型 `deepseek-v4-pro`；最大输出 Token 契约上限为 384000。该 provider 与通用 `openai-compatible` 并存，不改变后者的默认地址或模型。
- 模型输出必须通过 Zod 校验。模型暂时失败或终态输出不合法时采用保守策略进入下一题或结束，不增加追问；已保存回答不会丢失。模型动作越界属于内部处理失败，不新增或暴露类似 `INTERVIEWER_ACTION_NOT_ALLOWED` 的公开错误码。
