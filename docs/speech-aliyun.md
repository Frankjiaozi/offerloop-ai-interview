# 阿里云语音识别接入

## 目标链路

```text
浏览器采集麦克风
  -> 浏览器编码为 16 kHz / 16 bit / 单声道 WAV
  -> POST /api/speech/transcribe
  -> 本机后端获取并缓存 NLS Token
  -> 阿里云一句话识别 RESTful API
  -> 文本回填面试回答输入框
  -> 继续使用现有文字大模型链路追问与评分
```

AccessKey、NLS Token 和 AppKey 相关调用只存在于服务端。浏览器只上传音频，不下载长期凭证。
默认仅接受本机转写请求，Docker 端口也只绑定 `127.0.0.1`。公网多用户部署必须先增加登录鉴权和限流，不能只把 `ALLOW_REMOTE_SPEECH` 设为 `true`。

## 选择一句话识别的原因

- 面试回答天然适合“录一段、转成一段文字”。
- 一次 HTTP 请求即可完成，不需要维护双向音频流、重连和分片状态机。
- 阿里云官方支持 PCM/WAV、单声道、16 bit、8 kHz 或 16 kHz，单次不超过 1 分钟。
- 当前产品已有文字回答提交接口，转写完成后可直接复用现有状态机和报告链路。

## 阿里云准备

1. 登录阿里云并开通智能语音交互。
2. 在控制台创建项目，取得项目 **AppKey**。
3. 创建 RAM 用户并授予 `AliyunNLSSpeechServiceAccess`。若使用账号级 AccessKey，应限制其使用范围并避免多人共享。
4. 确认 RAM 用户与 NLS 项目属于同一阿里云账号。
5. 在 RAM 用户详情的“权限管理 → 个人权限”中确认已经出现 `AliyunNLSSpeechServiceAccess`；只创建 AccessKey 但未授权会返回 `No permission!`。
6. 打开本机 `/settings#speech`，填写地域、AppKey、AccessKey ID、AccessKey Secret。
7. 点击“测试语音链路”。测试会调用官方示例音频，验证 Token、权限、AppKey、模型与网络整条链路。
8. 保存后配置立即生效；若进程环境变量在外部覆盖了同名配置，再重启 `pnpm dev`。

也可以手工写入 `.env.local`：

```dotenv
ALIYUN_NLS_REGION_ID=cn-shanghai
ALIYUN_NLS_APP_KEY=your-project-app-key
ALIYUN_ACCESS_KEY_ID=your-ram-access-key-id
ALIYUN_ACCESS_KEY_SECRET=your-ram-access-key-secret
```

不要把上述值提交到 Git、Dockerfile、前端环境变量或文档。

## 运行约束

- 音频：16 kHz、16 bit、单声道 WAV。
- 面试页自动在 55 秒停止，服务端仍强制校验 60 秒上限。
- 单文件服务端上限为 2.5 MB。
- Token 按地域与 AccessKey ID 缓存，在到期前刷新。
- AppKey 对应控制台项目中的语种与场景模型；请求参数不能随意切换模型。
- 原始音频仅在请求内存中转发给阿里云，不写入 SQLite。
- 麦克风默认优先选择 `麦克风阵列 (Realtek(R) Audio)`；开发者电脑上若设备名不同，可在面试间下拉框手动切换，选择会应用于当前页面会话。

## 费用

阿里云价格会调整，以控制台为准。当前公开价格中，一句话识别约 3.50 元/千次，设置页的一次链路测试也计费一次。新用户免费试用额度以开通页面为准。

## 常见问题

| 现象 | 优先检查 |
| --- | --- |
| `SPEECH_NOT_CONFIGURED` | `.env.local` 是否完整，是否被外部环境变量覆盖 |
| `阿里云 Token 获取失败：No permission!` | RAM 用户“个人权限”中是否已授予 `AliyunNLSSpeechServiceAccess`，且授权范围包含当前资源 |
| `SPEECH_AUTH_FAILED` | AppKey 与 AccessKey 是否属于同账号，RAM 是否具备 NLS 权限 |
| 有音量但 `SPEECH_NO_SPEECH` | 控制台项目模型是否与中文普通话匹配，是否靠近麦克风清晰说话 |
| `SPEECH_AUDIO_INVALID` | 浏览器是否输出 16 kHz 单声道 WAV，服务端是否收到损坏文件 |
| `SPEECH_RATE_LIMITED` | 是否超过阿里云并发或 QPS 限制 |
| `SPEECH_PROVIDER_ERROR` | 阿里云服务状态、网络、DNS、代理与防火墙 |

排查时记录接口返回的 `taskId`，不要记录 NLS Token 或 AccessKey Secret。

## 官方资料

- 一句话识别 RESTful API：<https://help.aliyun.com/zh/isi/user-guide/restful-api-2>
- 获取 Token：<https://help.aliyun.com/zh/isi/getting-started/obtain-an-access-token-1>
- 产品计费：<https://help.aliyun.com/zh/isi/product-overview/pricing>
