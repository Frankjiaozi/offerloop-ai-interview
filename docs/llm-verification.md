# 真实模型联调检查表

真实模型联调需要团队提供自己的 API Key，不能提交到仓库。

## 配置

在 `.env` 或 `.env.local` 中设置：

```dotenv
LLM_PROVIDER=openai-compatible
LLM_WIRE_API=responses
LLM_BASE_URL=http://127.0.0.1:57321/v1
LLM_API_KEY=...
LLM_MODEL=deepseek-v4.1-flash
LLM_MAX_TOKENS=1200
LLM_TIMEOUT_MS=30000
```

也可以在系统 `/settings` 页面填写并点击“测试连接”，确认成功后再保存。

## 必须验证

- [ ] 创建一场面试，首题正常返回。
- [ ] 提交三条技术方向和关键词明显不同的回答。
- [ ] 三条追问能体现回答中的技术关键词或缺失证据，而不是固定同一追问。
- [ ] 报告显示“AI 深度评估”。
- [ ] 报告五维分数完整，且与明显错误、明显完整回答有区分。
- [ ] 保存一次调用耗时和大致 Token/费用记录。
- [ ] 临时移除 Key，确认自动降级到 mock，已保存回答不丢失。

## 建议证据

- 报告页面截图。
- 三条回答与对应追问截图。
- 控制台或兼容接口请求日志，必须脱敏 Key。
- 一份简短的模型调用成本和延迟记录。
