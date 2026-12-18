# 语音网关运行配置契约

本文档冻结 Next.js 与 Python Voice Gateway 共用的服务端运行配置。它不属于公开 HTTP API，也不能通过浏览器响应返回。

## 配置来源与安全边界

- 仓库根目录 `.env.local` 是本地开发的共享服务端配置来源。
- `VOICE_*`、`ALIYUN_*`、`DASHSCOPE_*` 和 `COSYVOICE_*` 只能在服务端读取。
- 浏览器只能获得同源实时会话和 offer 代理响应，不能获得网关地址和任何凭证。
- `.env.example` 只能保存空值和示例说明，不能提交真实凭据。

## 跨进程字段

| 变量 | 默认值 | 约束 |
| --- | --- | --- |
| `VOICE_GATEWAY_URL` | `http://127.0.0.1:7860` | Next.js 服务端专用；HTTP(S) 绝对地址，不能包含用户名或密码 |
| `VOICE_STT_PROVIDER` | `aliyun` | `aliyun` 或 `sensevoice` |
| `VOICE_TTS_PROVIDER` | `aliyun` | `aliyun`、`cosyvoice` 或 `kokoro` |
| `ALIYUN_NLS_REGION_ID` | `cn-shanghai` | `cn-shanghai`、`cn-beijing` 或 `cn-shenzhen` |
| `COSYVOICE_REGION` | `cn-beijing` | 百炼支持的六个区域 |
| `COSYVOICE_MODEL` | `cosyvoice-v3-flash` | 非空字符串，最长 128 字符 |
| `COSYVOICE_VOICE` | `longanhuan_v3` | 非空字符串，最长 128 字符 |

可选凭证字段包括 `ALIYUN_NLS_APP_KEY`、`ALIYUN_NLS_TOKEN`、`ALIYUN_ACCESS_KEY_ID`、`ALIYUN_ACCESS_KEY_SECRET`、`DASHSCOPE_API_KEY` 和 `COSYVOICE_WORKSPACE`。空字符串按未设置处理。

## 条件必填

- 任一 provider 使用 `aliyun` 时，必须配置 `ALIYUN_NLS_APP_KEY`，并提供 `ALIYUN_NLS_TOKEN` 或完整的 AccessKey ID/Secret。
- `VOICE_TTS_PROVIDER=cosyvoice` 时必须配置 `DASHSCOPE_API_KEY`。
- 使用本地基线 `sensevoice` + `kokoro` 时不要求云端凭证。
- 配置缺失应由服务端就绪检查返回不可用状态，不能暴露缺失值是哪个真实凭证内容。

执行 Schema 以 `src/contracts/speech.ts` 的 `VoiceGatewayRuntimeConfigSchema` 为准。
