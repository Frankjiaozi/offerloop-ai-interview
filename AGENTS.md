<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 功能开发与交付门禁

开始任何功能、修复或重构前，先阅读 `docs/team-collaboration.md` 第 6 节和
`docs/feature-delivery-checklist.md`。代码写完不等于任务完成。

- 接口、字段、事件、错误码或跨模块配置发生变化时，必须先完成独立契约 PR；功能 PR 不再混改已冻结契约。
- 写代码前先写风险矩阵，至少覆盖：输入上下界、失败路径、重复/重试、并发、取消/超时、到期/清理、权限与密钥、重启/多实例限制。
- 对每个风险明确实现位置和自动测试；不能用“以后补”“手工测过”代替本 PR 应有的定向测试。
- 涉及用户可见浏览器流程时，必须有可重复的 Playwright 或浏览器级 E2E；无法使用真实云服务时，用确定性测试替身覆盖 UI，真实凭据冒烟单独记录，不能互相替代。
- 涉及异步状态机时，必须测试成功、失败、重复、并发和响应丢失；涉及后台清理时，必须证明主流程不会被慢依赖阻塞。
- OpenAPI、文档、实现和测试必须声明同一组成功状态与错误码；配置缺失和依赖不可用不得混为同一个错误。
- 用户输入不符合契约时不得静默丢弃；要么在上游拒绝并让用户看见原因，要么由页面防御性提示。
- 进程内状态、单实例假设、粘性路由需求和生产开关行为必须在 PR 中明确披露。
- 功能 PR 提交前运行定向测试、`pnpm test:contracts`、`pnpm typecheck`、`pnpm test`、`pnpm build`；用户可见流程还必须运行 `pnpm test:e2e`。Python 改动运行 Ruff、Pyright 和网关测试。
- 先同步最新目标分支，再在最终提交上验证。评审后的任何新提交都必须重新运行受影响门禁并更新 PR 证据。
- PR 默认先建 Draft；只有代码、测试、证据和负责人确认都齐全后才转 Ready。其他模块的独立验收必须由其负责人确认，不能由作者代签。
