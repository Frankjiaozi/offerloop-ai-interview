# 本地与容器运行

## 本地

```bash
node --version
pnpm install
cp .env.example .env.local
pnpm dev
```

Windows PowerShell 复制环境文件可使用：

```powershell
Copy-Item .env.example .env.local
pnpm dev
```

Node.js 当前会打印 `node:sqlite` 实验特性提示，这是运行时提示，不影响本地演示。

## Docker

```bash
docker compose up --build
```

数据持久化到宿主机 `./data`。默认模型配置面向本机 OpenCode Go 的
`deepseek-v4.1-flash`；Docker 中 Base URL 默认通过
`host.docker.internal:57321` 访问宿主机网关。将 `LLM_API_KEY` 通过私密环境注入，不要写入镜像或 Git。

阿里云语音识别通过 `ALIYUN_NLS_APP_KEY`、`ALIYUN_ACCESS_KEY_ID`、
`ALIYUN_ACCESS_KEY_SECRET` 和可选的 `ALIYUN_NLS_REGION_ID` 注入。不要使用
`NEXT_PUBLIC_` 前缀，否则密钥可能被打包到浏览器。设置步骤见
[speech-aliyun.md](speech-aliyun.md)。

Docker 默认只把端口发布到 `127.0.0.1`，语音转写接口也只允许本机访问。若改成公网部署，应先完成身份认证和按用户限流；不要仅通过 `ALLOW_REMOTE_SPEECH=true` 暴露计费接口。

Docker Compose 会从项目根目录的 `.env` 插值上述变量。`.env` 已被 Git 忽略。

本地开发也可在 `/settings` 可视化保存到 `.env.local`。该页面定位为单机管理员功能，不应直接暴露在未经认证的公网服务中。

## 生产检查

- `GET /api/health` 返回 `status=ok`。
- `GET /api/openapi` 可读取。
- 完成一场面试后，`data/offerloop.db` 中会话、消息和报告都已落库。
- 重启服务后历史记录和报告仍存在。
- 若部署为公网多用户服务，先完成身份认证和 `userId` 数据隔离，当前版本定位为单机学生演示。

## 已验证与限制

- `pnpm build` 已生成 `.next/standalone/server.js`。
- `docker compose config` 已通过语法校验。
- `public/.gitkeep` 已补齐，Dockerfile 的 `public` 复制路径不会再因目录缺失失败。
- 本机 Docker Desktop daemon 未运行，因此未执行镜像构建；提交前应在 Docker 可用环境运行一次 `docker compose up --build`。
