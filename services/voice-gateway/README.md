# OfferLoop 实时语音网关

该服务是正式面试链路使用的独立 Pipecat 媒体进程，负责浏览器音频、VAD、
阿里云实时识别、自动打断与 CosyVoice 语音合成：

```text
面试页面（SmallWebRTC）
  -> Silero VAD
  -> AliyunRealtimeSTTService
  -> 浏览器提交真实回答到 Next.js
  -> VoiceRelayService
  -> CosyVoiceTTSService（longanhuan_v3）
  -> SmallWebRTC 音频输出
```

浏览器只处理实时媒体和界面事件。面试回答仍由现有 Next.js 回答接口校验、
持久化并生成真实面试官回复；网关不再包含固定的 EchoLLM 回显节点。

## 配置

网关读取仓库根目录 `.env.local`。所需配置包括：

```text
ALIYUN_NLS_REGION_ID=cn-shanghai
ALIYUN_NLS_APP_KEY=你的NLS项目AppKey
ALIYUN_ACCESS_KEY_ID=你的RAM AccessKey ID
ALIYUN_ACCESS_KEY_SECRET=你的RAM AccessKey Secret

VOICE_STT_PROVIDER=aliyun
VOICE_TTS_PROVIDER=cosyvoice

DASHSCOPE_API_KEY=你的百炼API Key
COSYVOICE_REGION=cn-beijing
COSYVOICE_WORKSPACE=
COSYVOICE_MODEL=cosyvoice-v3-flash
COSYVOICE_VOICE=longanhuan_v3
```

`DASHSCOPE_API_KEY` 只存在于服务端。不要把真实密钥写入 `.env.example`、
浏览器代码、日志或 Git。

网关会在发送 `bot-ready` 前预热 TTS 会话：CosyVoice 提前建立 DashScope 合成连接，
NLS TTS 回退提前取得并缓存 Token。预热最多等待 3 秒；失败或超时不会阻塞就绪，
第一条回复会回退到正常按需连接，迟到建立的预热连接会在后台关闭。

当前正式选择是：

- 实时识别：阿里云 NLS 实时识别。
- 语音合成：百炼 CosyVoice `cosyvoice-v3-flash` / `longanhuan_v3`，24 kHz PCM。
- 保留 NLS `aiyu` 作为显式配置的 TTS 回退。
- 已移除实验阶段的本地 SenseVoice/FunASR 和 Kokoro provider，运行配置只接受阿里云识别与百炼/NLS 合成。

## 运行

在仓库根目录执行：

```powershell
./services/voice-gateway/scripts/run.ps1
```

网关监听 `http://localhost:7860`。浏览器不直接访问网关；Next.js 服务端用
`VOICE_GATEWAY_URL` 代理创建会话、SDP offer 和 ICE candidate，并在显式释放、
到期或面试结束时通知网关停止播报和关闭会话。

脚本使用以下 ASCII 路径虚拟环境，避免中文路径影响本地模型依赖：

```text
%LOCALAPPDATA%\OfferLoopVoiceSpike\.venv
```

## CosyVoice 冒烟

```powershell
./services/voice-gateway/scripts/smoke-cosyvoice.ps1
```

默认输出：

```text
services/voice-gateway/server/artifacts/cosyvoice-longanhuan-v3-smoke.wav
```

生成文件在 `.gitignore` 中忽略，不提交到仓库。

## 浏览器协议

浏览器通过 Pipecat SmallWebRTC 连接并监听标准转写事件。正式面试回合由网关
通过已冻结的自定义 RTVI 消息通知前端：

```json
{
  "type": "offerloop.user-turn",
  "turnId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
  "text": "聚合后的用户最终转写（至少两个字符）"
}
```

前端将回答提交给真实面试接口，收到面试官回复后发送：

```json
{
  "type": "offerloop.speak",
  "data": {
    "utteranceId": "面试消息 ID",
    "replyToTurnId": "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
    "text": "真实面试官回复"
  }
}
```

网关还会发送 `offerloop.playback` 的 `started`、`completed`、`interrupted`
或 `discarded` 事件。同一 `utteranceId` 的重复消息会被忽略；唯一例外是断线
期间为 `interrupted/connection-lost` 的播报，可在同一 OfferLoop 会话重连后
重试。新回合、用户开口和会话释放都会先停止 TTS 和输出队列，再发送终态事件。

## 部署边界

实时会话的控制记录保存在 Next.js 进程内存中，适用于当前的本机单进程运行。
它不支持多实例共享，也不支持重启后续用同一个控制记录；部署多个实例时，
创建会话、offer、ICE、释放和结束请求必须命中同一实例（例如使用粘性会话），
或者先增加数据库/Redis 等共享会话存储。Voice Gateway 自己仍会在连接丢失的
宽限期后停止媒体任务，但这不能替代 Next.js 侧的控制记录。

## 当前测试

```powershell
$env:UV_PROJECT_ENVIRONMENT = Join-Path $env:LOCALAPPDATA "OfferLoopVoiceSpike\.venv"
uv sync --project ./services/voice-gateway/server --locked
Push-Location ./services/voice-gateway/server
uv run --frozen python -m unittest discover -s tests -p "test_*.py"
Pop-Location
```

验证重点包括临时/最终识别结果映射、TTS `context_id`、用户打断后的任务取消、
旧音频隔离、真实回答幂等提交以及完整浏览器对话体验。
