# OfferLoop 缺陷与已知问题清单（D 侧）

> 维护：D（@531865hailang）  
> 更新时间：2026-12-17  
> 代码基线：`d00d63e`（main）  
> 说明：本清单区分“开放缺陷”“已关闭/已修复问题”和“已知限制/未验证项”。未验证的限制不冒充缺陷，也不写成已验证通过。

## 1. 当前结论

- 截至基线 `d00d63e`，D 侧自动化验证通过：`typecheck` 通过；全量测试 17 个测试文件 / 98 个测试通过；官方 E2E 3 passed。
- 当前没有 D 侧已确认、仍开放的产品缺陷。
- GitHub 中与 D 相关的开放 Issue 为 [#19](https://github.com/Frankjiaozi/offerloop-ai-interview/issues/19)，性质是需求 #4 收尾跟踪，不是产品缺陷。
- 实时语音实现 PR [#26](https://github.com/Frankjiaozi/offerloop-ai-interview/pull/26) 仍是 Draft，尚未合并进 main；它的播报/打断验收字段还未经过 D 侧正式确认，本清单不把它记为已修复或已验收。

## 2. 开放缺陷

| 编号 | 严重度 | 问题 | 影响 | 状态 |
| --- | --- | --- | --- | --- |
| — | — | 暂无 D 侧已确认的开放产品缺陷 | — | — |

## 3. 已关闭 / 已修复问题

| 编号 | 类型 | 问题 | 处理 | 验证 |
| --- | --- | --- | --- | --- |
| D-QA-01 | 测试入口 | `test:e2e` 只指向 `interview-flow.spec.ts`，新增的 materials spec 不会运行 | [PR #21](https://github.com/Frankjiaozi/offerloop-ai-interview/pull/21) 改为 `playwright test`，合并 `7f0b64f` | 官方 E2E 3 passed |
| D-QA-02 | 文档 | README 第 110 行仍是“团队创建远程仓库后填 URL”占位 | [PR #23](https://github.com/Frankjiaozi/offerloop-ai-interview/pull/23) 改为实际 GitHub 地址，合并 `72198f7` | 仅文档改动，B Approve |
| D-QA-03 | 环境 | D 的本机没有 Chrome，Playwright 配置固定 `channel: "chrome"`，E2E 无法启动 | 安装 Chrome；未改 Playwright 配置 | 官方 E2E 3 passed（Chrome） |
| D-QA-04 | 环境 | 本机 `corepack` 不可用，无法直接用常规入口 | 改用 `npx -y pnpm@11.25.0 ...` | typecheck、全量测试、E2E 均执行成功 |
| D-QA-05 | 环境 | `git fetch` 曾出现连接重置，不能及时同步 | 通过 GitHub Desktop 同步后继续；后续 fetch 正常 | 本地 main 已多次同步到最新提交 |
| D-QA-06 | 构建副作用 | `next build` 曾生成/改动 `next-env.d.ts`，污染工作区 | 每次构建后检查并还原，未提交该生成改动 | 当前工作区 clean |
| D-QA-07 | 环境认知 | 曾误以为 CI 跑在 Gitee、Actions 不生效 | 核对后确认团队使用 GitHub Actions，`ci` 已启用且最新 main 成功 | 以 GitHub Actions 为准 |

## 4. 已知限制与未验证项（不作为已修复缺陷）

| 编号 | 限制 | 当前口径 |
| --- | --- | --- |
| LIM-01 | 真实模型追问未验证 | 本机 `LLM_API_KEY` 为空，C 的 S4 标记 SKIP；自动化材料 E2E 使用 mock/离线提供方。不能写成真实模型端到端已验证。 |
| LIM-02 | 实时语音实现未进入 main | PR #26 是 Draft；D 尚未确认其播报/打断字段。PR #26 的实机验证由用户反馈，不等同于 D 侧独立 E2E 验收。 |
| LIM-03 | 摄像头未实现 | 新想法只到讨论/语音契约范围；当前无摄像头功能或契约，不列入缺陷。 |
| LIM-04 | 旧语音接口兼容期 | PR #26 声称保留旧 `/api/speech/transcribe`；旧链路在实时语音实现合并后的兼容性需在下一阶段重新验证。 |
| LIM-05 | 岗位筛选范围 | D1 只显示历史记录中出现过的岗位；若产品要求固定显示全部岗位，需另提需求，不是当前 bug。 |
| LIM-06 | 本机环境限制 | 官方 E2E 依赖 Chrome；`corepack` 不可用需 npx 回退；这些是环境条件，不是产品缺陷。 |
| LIM-07 | pnpm storeDir 变更（已解决） | PR #24 已合并（8eb6f73）；项目内 `.pnpm-store` 已生效，旧 D 盘根 store 已删除；不再作为开放限制。 |
| LIM-08 | D 文档待办（PR #29 评审中） | D4 PR #25、D5 PR #27 已合并；需求 #4 的路线图、development-history、README 文档入口随 PR #29 更新，当前为评审中；不是产品缺陷。 |

## 5. 复现与记录

- 当前基线复跑命令：
  ```powershell
  npx -y pnpm@11.25.0 typecheck
  npx -y pnpm@11.25.0 test
  npx -y pnpm@11.25.0 test:e2e
  ```
- D 侧测试记录见 [docs/03-development/testing-record.md](./testing-record.md)；PR #25 已合并。
- 后续若发现新的开放缺陷，优先在 GitHub Issue 中登记，并在本文件增加编号、复现步骤、影响范围和证据链接。
