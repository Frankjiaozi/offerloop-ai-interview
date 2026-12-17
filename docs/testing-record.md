# OfferLoop 测试记录与验收证据（D 侧）

> 提供人：D（@531865hailang）  
> 日期：2026-12-17  
> 代码基线：`d00d63e`（main；包含 PR #22 实时语音契约合并）  
> 对应范围：需求 #4 简历/JD/项目材料个性化；D1–D3 页面质量证据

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

说明：PR #22 只是契约合并，实时语音实现分支 `refactor/voice-realtime` 尚未进入 main，不能把本记录当成实时语音功能验收。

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

## 5. 截图与证据归档

截图已归档到 [`docs/assets/`](assets/)：

| 截图 | 内容 |
| --- | --- |
| [history-role-filter-all-2026-12-14.png](assets/history-role-filter-all-2026-12-14.png) | 历史页岗位筛选（全部岗位） |
| [history-role-filter-empty-2026-12-14.png](assets/history-role-filter-empty-2026-12-14.png) | 历史页岗位筛选空态 |
| [history-error-state-2026-12-15.png](assets/history-error-state-2026-12-15.png) | 历史页加载失败错误态 |
| [history-error-retry-success-2026-12-15.png](assets/history-error-retry-success-2026-12-15.png) | 历史页重试成功 |
| [e2e-materials-form-2026-12-15.png](assets/e2e-materials-form-2026-12-15.png) | 材料填写与提交页面 |
| [e2e-materials-report-2026-12-15.png](assets/e2e-materials-report-2026-12-15.png) | 报告中的材料来源 |

C 的验收证据包中的报告来源截图以其原始 PDF 为准；本记录归档的是 D 侧页面 E2E 的复现截图。

## 6. 文档待办与已知限制

- 需求 #4 相关的 `docs/product-requirements-and-roadmap.md` 需求状态、`docs/development-history.md` 迭代记录、README 文档入口仍需 D 同步；Issue #19 仍 open。
- 真实模型追问未验证：本机未配置真实 LLM 凭据，C 的 S4 标记为 SKIP；当前通过项基于 mock/离线提供方。
- 实时语音和摄像头未在本记录验收：PR #22 只是契约；`refactor/voice-realtime` 尚未进入 main，摄像头尚无实现。
- PR #24（`storeDir: .pnpm-store`）仍是 open；本记录不依赖该配置变更。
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
