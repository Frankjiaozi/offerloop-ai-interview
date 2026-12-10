# 定向测试记录

按要求没有运行全量测试，开发过程中按模块执行相关测试。

## 模块一：工程基线

执行：

```bash
pnpm test:contracts
pnpm test:db
pnpm typecheck
```

结果：

- 契约测试 3/3 通过：默认值、输入校验、五维报告完整性。
- 数据层 4/4 通过：建表、迁移幂等、事务回滚、异步回调拒绝。
- 类型检查通过。

## 模块二：题库、RAG、面试与报告

执行：

```bash
pnpm test:rag
pnpm test:interview
pnpm test:report
pnpm test:llm
pnpm typecheck
pnpm build
```

结果：

- RAG 3/3：岗位知识入库、Spring 事务命中、零命中不注入无关知识。
- 面试 3/3：创建会话、短回答追问、重复 ID 幂等、并发回答单推进。
- 报告 2/2：五维报告持久化、并发结束仅生成一份。
- 模型适配 1/1：通过本地 OpenAI-compatible Chat Completions 测试服务器验证结构化调用。
- 类型检查和生产构建通过。

## 模块三：前端体验

执行：

```bash
pnpm test:ui
pnpm test:settings
pnpm test:e2e
pnpm typecheck
pnpm build
```

浏览器关键路径：

1. 首页 API 数据正常加载。
2. 选择 Java 后端并创建面试。
3. 输入技术回答，收到追问/下一题，进度从 1/5 更新到 2/5。
4. 结束面试后生成综合分 77 的五维报告。
5. 练习记录、成长面板和 RAG 知识检索正常。
6. 390×844 移动端岗位配置页无横向溢出。

结果：

- 展示和相关工具测试 4/4：分数环、岗位数据、输入法组合态、幂等键复用。
- 模型设置 3/3：密钥脱敏、保留/清除密钥、mock 连接测试。
- Playwright 2/2：完整面试主链路；模型设置页离线连接测试。
- 类型检查和生产构建通过。

## 提交前可靠性整改

- 面试测试新增处理锁超时回收、超时拒绝新回答，共 5/5 通过。
- 报告测试新增超时结束标记和逐题 RAG 来源，共 3/3 通过。
- 模型适配测试验证 `max_tokens` 随请求发送。
- `docker compose config` 通过；`public/` 目录缺失导致的 Dockerfile 问题已修复。

## 模块四：阿里云语音识别

执行：

```bash
pnpm test:contracts
pnpm test:settings
pnpm test:speech
pnpm typecheck
pnpm test:e2e
pnpm build
docker compose config --quiet
```

结果：

- 契约与设置 11/11 通过：语音设置脱敏、地域持久化、本机访问限制和缺参拒绝。
- 语音模块 11/11 通过：Realtek 麦克风默认选择、16k/16bit/单声道 WAV 编码、下采样、伪造 WAV 头拒绝、分块超限 413、远程访问拒绝、地域网关、超时映射和无语音错误。
- Playwright 2/2 通过：面试主链路及设置页阿里云语音配置入口可见。
- 类型检查、生产构建和 Docker Compose 语法检查通过。

真实阿里云识别需要在 `/settings#speech` 填写项目凭证，并点击“测试语音链路”。测试按钮会执行一次 Token 获取和官方示例音频识别，用于验证真实账号、权限、AppKey、地域和网络。

现场验证时已使用 RAM 用户 `offerloop-speech` 完成 `AliyunNLSSpeechServiceAccess` 账号级授权；官方示例音频成功返回“北京的天气。”，实测约 915 ms。

## 接口冒烟

- `GET /api/openapi`：200，响应约 19 KB，含会话和报告 schema。
- `POST /api/interviews` 非法 JSON：400 `INVALID_JSON`。
- `GET /api/interviews?limit=abc`：422 `VALIDATION_ERROR`。

## 视觉检查

桌面检查页面：首页、岗位配置、面试间、报告、练习记录、知识库。

移动检查页面：岗位配置。导航切换为底部栏，卡片变为单列。

## 尚未自动化

- 真实麦克风权限拒绝和浏览器兼容矩阵。
- 阿里云真实账号的现场识别、费用和并发限额验证；自动化测试已覆盖请求与错误契约，但不包含用户私有凭证。
- 配置真实付费模型的现场联调、费用与时延测试；代码和 HTTP 适配已测试，检查表见 `docs/llm-verification.md`。
- 多实例部署压力测试。

这些项目已列入 `docs/maintenance-backlog.md`，不影响当前单机实训演示。
