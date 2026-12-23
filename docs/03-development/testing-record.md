# OfferLoop 测试记录与验收证据（D 侧）

> 提供人：D（@531865hailang）<br>
> 日期：2026-12-17<br>
> 代码基线：`d00d63e`（main；包含 PR #22 实时语音契约合并）<br>
> 对应范围：需求 #4 简历/JD/项目材料个性化；D1–D3 页面质量证据

> **最新验收（2026-12-23，main `5fe79b2`）见下方“0. 最终验收补充”。第 1 节起为 2026-12-17 的历史记录，基线仍为 `d00d63e`。**
>
> 历史记录中“Issue #19 仍 open”等状态已过时；#19 已于 2026-12-21 关闭。

## 0. 最终验收补充

> 日期：2026-12-23
> 代码基线：`5fe79b2`（main，PR #67 已由 C/B/D 审核后合并）
> 范围：#32 前端重构与视觉改版、#33 PDF/DOCX 简历导入、#59 手动实时语音前端接入，以及合并后的最终回归

### 0.1 验证结果

| 验证项 | 命令 / 入口 | 结果 |
| --- | --- | --- |
| 单元与集成测试 | `node node_modules/vitest/vitest.mjs run` | 32 个文件 / 252 项测试通过 |
| 类型检查 | `node node_modules/typescript/bin/tsc --noEmit` | 通过 |
| 生产构建 | `node node_modules/next/dist/bin/next build` | 通过；standalone 产物可用 |
| 完整 E2E | `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3002 pnpm exec playwright test` | 8 passed（14.9s） |
| Python 语音网关 | `uv run --frozen python -m unittest discover -s tests -p "test_*.py"` | 43 项通过（本轮材料核验补充） |
| 健康检查 | `GET /api/health` | `status=ok`，`roles=4`，`questions=40`，本机未配置 Key 时 `llmProvider=mock` |
| 页面冒烟 | `/`、`/interview/new`、`/history`、`/knowledge`、`/settings` | 全部 HTTP 200；静态资源 200 |

E2E 使用独立数据库副本，不写入本地演示库；8 条用例覆盖首页主地标、开始面试过渡、320px 设置页、转录气泡、768px 暂停恢复、完整面试报告、设置页离线连接测试，以及简历+JD 材料链路。D 的本地生产部署仍保留原 `data/offerloop.db`，历史 20 场可读。

### 0.2 #33 简历导入页面证据

- 最终 main 的 `materials-flow` 通过：在新建面试页选择合法 PDF、服务端解析并回填标题/正文、补填 JD、创建面试、作答、结束，报告显示“简历：…”和“目标岗位 JD：…”。
- 解析与接口覆盖：材料导入路由 19 项、解析器 18 项、材料契约 14 项、上传 UI 2 项等；完整套件见 0.1。
- 当前截图（本机 main 生产服务，PDF 导入后的回填状态）：

![简历 PDF 导入并回填](../assets/material-import.png)

### 0.3 #59 手动实时语音验收说明

- 前端已接入 manual 模式：固定会话输入模式、保留 pending 原文与 `turnId`、`pendingRetry` 禁用“断开语音并改用文字”、结束/返回/离页保护均已由 D 复核；C/B 对 PR #67 的手动语音项亦已确认。
- A/用户报告真实麦克风与真实 DeepSeek Key 验证通过；D 本轮未独立使用真实麦克风或真实 Key 复测。D 的独立证据为代码复核、相关 hook/语音测试、完整 E2E，以及本地 health/pages 冒烟。
- 本机部署未启动 Python Voice Gateway，且 `.env.local` 未配置阿里云语音凭据；因此本地部署的真实语音链路不作为 D 已验证项。

### 0.4 #32 前端重构与视觉改版

最终 main 的完整 E2E 8/8 通过；当前界面截图见 `docs/assets/interview-setup.png` 与 `docs/assets/interview-room.png`（PR #69 引入）。本机 320px/768px 回归与主要页面冒烟均通过。

### 0.5 已知限制与边界

- 本机 `.env.local` 未配置 LLM API Key，生产服务通过 mock 提供方运行；D 未独立验证真实 DeepSeek 调用，仅记录 A/用户的真实验收结论。
- 本次部署只启动 Next.js Web 主服务，未启动 Python Voice Gateway；真实语音识别/播报取决于外部凭据与网关，不能由本记录推断为已验证。
- 自动化测试中的阿里云实时识别、CosyVoice 和付费 LLM 使用 mock 或测试替身；真实外部服务调用仍需使用有效凭证单独验证。
- `pnpm` 在严格依赖隔离下曾无法让 Turbopack 解析阿里云传递依赖；D 本机使用 `CI=true pnpm install --frozen-lockfile --shamefully-hoist` 后完成构建。该配置属于本机环境处理，不改变应用契约或运行时代码。
- E2E 运行在独立数据库副本上；它们验证页面与接口行为，但不等同于生产数据库迁移演练。

## 1. 范围与来源

本记录汇总 D 侧测试、页面证据和已知限制，作为需求 #4 验收和项目文档的输入。

- **C 侧证据**：C 于 2026-12-15 提供的《需求 #4 验收证据包（C 侧）》，覆盖服务端测试和分阶段 E2E（S1–S6）。
- **D 侧证据**：D1 岗位筛选、D2 历史页错误态与重试、D3 材料链路 E2E 的页面验证、截图和本轮复跑的正式 E2E。
- **当前基线**：`d00d63e`；本轮复跑时间为 2026-12-17。C 的证据包基线较早（`9b4c214`），本记录保留其原始结论并标注当前复跑结果。

## 2. 完成内容与提交

| 项目 | 内容 | 提交 / PR |
| --- | --- | --- |
| D1 | 历史页岗位筛选和条数联动 | PR #10，合并 `dfd13d9` |
| D2 | 历史页加载失败错误态与重试 | PR #17，合并 `6ec5040` |
| D3 | 材料链路页面 E2E：简历+目标 JD → 面试 → 五维报告材料来源 | PR #20，合并 `6ca2ed1` |
| 页面 E2E 正式入口 | `test:e2e` 改为 `playwright test`，纳入全部 E2E spec | PR #21，合并 `7f0b64f` |
| 实时语音契约 | 会话、同源 offer/ICE、`user-turn`、`speak` 契约合并；**不包含实现** | PR #22，合并 `d00d63e` |
| README 远程仓库地址 | D6；只改 README 一行 | PR #23，合并 `72198f7` |

说明：PR #22 只是契约合并；在 2026-12-17 的历史时点，实时语音实现分支 `refactor/voice-realtime` 尚未进入 main，不能把本记录当成实时语音功能验收。当前实时语音实现已通过 PR #62、#67 进入 main，见文首“0. 最终验收补充”。

## 3. 测试清单与本轮结果

### 3.1 D 侧复跑（代码基线 `d00d63e`）

| 命令 | 结果 |
| --- | --- |
| `npx -y pnpm@11.25.0 typecheck` | 通过 |
| `npx -y pnpm@11.25.0 test` | 17 个测试文件 / 98 个测试全部通过（1.12s） |
| `npx -y pnpm@11.25.0 test:e2e` | 3 个 E2E 全部通过（18.4s） |

本机 `corepack` 不可用，因此使用 `npx -y pnpm@11.25.0` 执行；正式 E2E 使用本机 Chrome（Playwright `channel: "chrome"`）。

### 3.2 C 侧服务端证据（历史基线）

- C 的自动化测试：4 个测试文件、21 项测试通过。
- 自动化服务端 E2E：S1–S6 中 **S4 标记 SKIP**，其余阶段通过；S4 对应真实模型追问关键词验证（原因：未配置真实 LLM 凭据）。
- 自动化服务端 E2E 使用 **1 份简历 + 1 份目标 JD**；项目材料由 C 的 **3 材料人工会话**覆盖。
- 不把 S4 的 SKIP 或 mock 追问写成“真实模型追问已验证”。

## 4. 端到端分阶段记录

| 阶段 | 验证内容 | 结果 |
| --- | --- | --- |
| C 服务端 S1–S6 | 材料入库、面试创建、回答透传、结束与报告来源 | 通过；S4 SKIP（未配置真实 LLM 凭据） |
| C 项目材料人工会话 | 简历、目标 JD、项目材料三类材料处理 | 通过（人工会话） |
| D 页面材料链路 | 填简历+JD → 创建 → 回答 → 结束 → 报告出现材料来源 | PASS |
| 官方 E2E 入口 | `interview-flow` 2 条 + `materials-flow` 1 条 | PASS（3 passed / 18.4s） |
| D2 错误态与重试 | 接口失败显示错误面板，重试后恢复 | PASS（人工页面验证） |

## 5. 截图与证据状态

原 D 侧截图素材已过期，已于 2026-12-23 从当前文档包移除。页面验收结果以自动化 E2E 记录为准。

## 6. 文档待办与已知限制

- 历史时点（2026-12-17）：需求 #4 相关的 `docs/01-project/product-requirements-and-roadmap.md` 需求状态、`docs/03-development/development-history.md` 迭代记录、README 文档入口仍需 D 同步；当时 Issue #19 仍 open。当前状态：Issue #19 已于 2026-12-21 关闭，文档入口和分类路径已同步。
- 真实模型追问未验证：本机未配置真实 LLM 凭据，C 的 S4 标记为 SKIP；当前通过项基于 mock/离线提供方。
- 历史时点（2026-12-17）：实时语音和摄像头未在本记录验收，PR #22 只是契约，`refactor/voice-realtime` 尚未进入 main。当前状态：手动实时语音已随 PR #62、#67 进入 main；摄像头仍不在本记录的验证范围。
- 历史时点（2026-12-17）：PR #24（`storeDir: .pnpm-store`）仍是 open；当前状态：PR #24 已于 2026-12-17 合并。
- 官方 E2E 需要 Chrome；本机 `corepack` 不可用，使用 `npx -y pnpm@11.25.0` 回退。若环境不同，需先安装 Chrome 再运行。

## 7. 复现命令

```powershell
npx -y pnpm@11.25.0 typecheck
npx -y pnpm@11.25.0 test
npx -y pnpm@11.25.0 test:e2e
```

## 8. 关联记录

- PR #10：D1 岗位筛选
- PR #17：D2 错误态与重试
- PR #20：D3 材料链路 E2E
- PR #21：`test:e2e` 纳入全部 E2E
- PR #22：实时语音契约（仅契约）
- Issue #19：需求 #4 收尾跟踪
- 原始测试输出暂存 `_工作台/03-草稿/d4-typecheck-output.txt`、`d4-test-output.txt`、`d4-e2e-output.txt`
