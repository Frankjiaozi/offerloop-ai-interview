# 简历 / JD 个性化：必须统一的标准

> 配套文档：[简历 / JD 个性化：设计说明](./materials-personalization-design.md)
>
> 用途：四个人并行开发时，先在这些点上达成一致，避免各写各的最后返工。
> 标注 ★ 的条目**不先定就会返工**。
>
> 对应需求：产品需求文档第四节 #4「简历、JD 与 RAG 个性化」，主责 C，协作 A、B。
>
> 状态（2026-12-15）：本文已按 PR #12 审核意见更新，并同步 B-3（PR #15）/ B-4（PR #16）合并结果，与 `main`（9b4c214）的实际实现对齐。

---

## 一、数据字段

| 项 | 标准 | 为什么 | 拍板 |
| --- | --- | --- | --- |
| ★ 请求输入 | `{ kind, title, content }`（不含 `summary`） | 前端提交的最小结构 | B 确认（PR #5） |
| ★ 落库结构 | `{ id, kind, title, content, summary }` | `id` 与 `summary` 都由服务端生成 | B 确认（PR #7 #9） |
| ★ `kind` 取值 | `"resume"` / `"jd"` / `"project"`（小写英文） | 存库、传参、显示都依赖它 | C 提议，B 确认 |
| ★ 命名风格 | TypeScript 用 camelCase，数据库列用 snake_case | 与项目现有代码一致 | 沿用现状 |
| ★ 字段可选性 | `materials?` 整体可选；不传或空数组 = 不做个性化 | 保证新旧调用共存 | B（PR #5） |
| 内容上限 | `content` ≤ 20000 字符，`summary` ≤ 200 字符 | 防请求过大、防提示词爆炸 | 契约中已实施 |
| 切分上限 | 单份材料 ≤ 20 小节，每小节 ≤ 1200 字符（仅内存结构，不入库） | 控制注入量 | C（`materials.ts`） |
| 材料数量 | 同一场面试最多 3 条（数组 `max 3`） | 简化 UI 与存储 | 契约中已实施 |
| ID 生成 | 由后端在 `create.ts` 中生成（`randomUUID`） | 前端传入的 ID 不可信 | B（PR #9） |
| 时间格式 | ISO 8601 字符串（与现有 `created_at` 一致） | 与既有表一致 | 沿用现状 |
| 存储方式 | **`interview_sessions.materials_json`**（`TEXT NOT NULL DEFAULT '[]'`，迁移 v3） | 随会话行一起保存/删除；**不单独建表、无外键级联** | B（PR #7） |

## 二、接口约定

| 项 | 标准 | 拍板 |
| --- | --- | --- |
| ★ 创建接口 | `POST /api/interviews` 新增可选 `materials` 数组 | B（PR #5） |
| ★ 响应兼容 | 不修改任何现有字段，只做新增 | B |
| 校验失败 | 统一返回 `422 VALIDATION_ERROR`，附可读中文消息 | B |
| 超限处理 | 复用现有错误体系，不新造 HTTP 状态码 | B |
| 接口文档 | OpenAPI 由 Zod 契约自动生成（`src/server/openapi/document.ts`），无需手工改 `paths/interviews.ts`；`docs/01-project/api-contract.md` 示例已随 PR #5 更新 | B |
| 前端调用 | `src/app/interview/new/page.tsx` 创建请求带上 `materials` | A（PR #11） |

## 三、提示词与安全

| 项 | 标准 | 为什么 |
| --- | --- | --- |
| ★ 不可信数据包裹 | 材料一律包在 `UNTRUSTED_DATA_START` / `UNTRUSTED_DATA_END` 之间 | 防止"简历里写指令"被执行 |
| ★ 材料不能改规则 | 系统提示固定，材料只作为资料 | 需求文档明确要求 |
| 注入路径 | `formatMaterialsForPrompt` 把材料摘要整体做 JSON 序列化并转义边界标记后，注入追问与评分提示词；**未实现**"原文按当前问题检索"（见第九节待确认） | 控制 token 消耗、防止伪造区段 |
| 防护测试 | 任何依赖模型的改动都必须带一条注入用例（含伪造 `UNTRUSTED_DATA_END` 的场景） | 答辩硬证据 |
| 空材料行为 | 与改造前完全一致（回归测试覆盖） | 不破坏已有功能 |

## 四、前端约定

| 项 | 标准 | 拍板 |
| --- | --- | --- |
| ★ 输入区位置 | `/interview/new` 表单内新增区块，不另开页面 | A（PR #11） |
| 字数提示 | 与后端上限一致（标题 60 / 正文 20000），超出时前端先拦截 | A |
| 本地缓存 | `localStorage` 的 key 用 `offerloop:interview-material-drafts:v1` | A（PR #11） |
| 缓存内容 | 只存材料草稿文本，不存任何面试数据 | A |
| 清空入口 | 提供显式的"清空材料"按钮（带确认） | A |
| 移动端 | 三列网格收为单列，可用 | A |
| 报告来源样式 | 报告页无需改组件：`sources` 中的 `type: "material"` 条目直接渲染，badge 显示"简历 / 目标岗位 JD"等 | C（PR #8） |

## 五、测试与验收

| 项 | 标准 |
| --- | --- |
| ★ 每个 PR 必过 | 定向测试 → 全量测试 → `tsc --noEmit` → `next build` |
| ★ 新参数必有回归用例 | "不传材料时结果与改造前一致" |
| ★ E2E 主链路 | `tests/e2e/interview-flow.spec.ts` 保持通过 |
| 覆盖率 | 不做硬性百分比，但超长、空、注入三条分支必须有用例 |
| 验收口径 | 每条需求对应一个可演示入口 + 一条可执行测试 |

## 六、协作与提交

| 项 | 标准 |
| --- | --- |
| 分支命名 | `feat/<域>-<简述>`，例如 `feat/rag-materials` |
| 提交信息 | `feat(rag): ...` / `fix(api): ...`，一个提交只表达一件事 |
| 契约变更 | 单独一个 PR，不与功能混提 |
| 评审 | 每个 PR 至少一人；契约与数据库改动必须对应负责人评审 |
| 合并方式 | 建议 Squash and merge |
| 主分支 | `main` 受保护，禁止直接推送 |
| 文件所有权 | 遵循团队文档 5.2 / 7.3；改别人文件先沟通 |

## 七、答辩口径（统一说法，避免各说各的）

| 项 | 统一表述 |
| --- | --- |
| 个性化范围 | "个性化体现在追问和评分，主问题仍由题库确定" |
| RAG 性质 | "本地词法检索，不是向量检索" |
| 确认步骤 | "输入框本身可编辑，修改即确认；不设额外确认步骤" |
| 材料安全 | "材料作为不可信数据注入，不改变系统提示与安全规则" |
| AI 参与度 | "模型用在追问生成与报告评估两处，失败自动回退规则引擎" |

## 八、十条速记（发群用）

1. 请求输入：`kind / title / content`；落库另有 `id / summary`
2. `kind` 三种取值：`resume` / `jd` / `project`
3. `materials` 可选，不传等于原行为
4. 内容上限 2 万字符、摘要 200 字符、最多 3 条
5. 后端生成 `id`（`randomUUID`），摘要由 `prepareMaterial` 生成
6. 存于 `interview_sessions.materials_json`（迁移 v3），不单独建表
7. 材料必须包在 `UNTRUSTED_DATA` 区段，边界标记不可伪造
8. 每个 PR 必过：定向 + 全量 + tsc + build
9. 新参数必须有"不传时不变"的回归用例
10. 分支 `feat/...`、契约单独 PR、main 不直推

---

## 九、确认清单（截至 2026-12-15）

### B 侧

- [x] 材料字段 `kind / title / content`：PR #5 已合并
- [x] 存储方式：实际采用 `interview_sessions.materials_json` 列（迁移 v3，非独立表、无级联删除）：PR #7 已合并
- [x] `CreateInterviewRequest` 增加可选 `materials` 字段：PR #5 已合并
- [x] 服务端校验上限（content ≤ 20000、数组最多 3 条）：契约中已实施
- [x] 创建时 `create.ts` 逐条调用 `prepareMaterial`、生成 `id`、写入 `summary`：PR #9 已合并
- [x] `answer.ts` 读取 `session.materials` 传给 `coach`：**已完成（B-3，PR #15）**
- [x] `finish.ts` 读取 `session.materials` 传给 `evaluateInterview`：**已完成（B-3，PR #15）**
- [x] 读取层 `normalizeStoredMaterials` 归一历史 summary：**已完成（B-3，PR #15）**
- [x] 透传 / 无材料回归 mock 单测：**已完成（B-4，PR #16）**

### A 侧

- [x] 输入区放在 `/interview/new` 表单内：PR #11 已合并
- [x] `localStorage` key `offerloop:interview-material-drafts:v1` + 显式清空按钮：PR #11 已合并
- [x] "输入框可编辑即视为确认"，不设额外确认步骤：PR #11 已按此实现
- [x] 输入区排期：已完成

### 共同确认

- [x] 出题边界：主问题仍由题库确定，个性化放在追问与评分（B 已于 2026-12-13 确认）
- [x] 答辩口径按第七节统一表述

### 明确的未实现 / 后续计划

- [ ] "原文按当前问题检索"：当前只注入摘要，未做按题检索材料的实现；如需实现走新需求确认
- [x] 服务端端到端验证（C）：创建带材料面试 → 材料落库（summary 非空）→ 报告逐题出现 `type: "material"` 来源；无材料回归通过。记录见 `.tools/e2e-materials-record.md`，实测会话 `b5ff7bea-73bb-498d-9fd9-9100ea82c649`
- [x] 页面级带材料 E2E（D 主责）：在浏览器里填写材料 → 完成面试 → 报告页看到材料来源条目；已由 `tests/e2e/materials-flow.spec.ts`（PR #20）覆盖，测试记录见 PR #25
- [ ] 真实模型下追问引用项目 / JD 关键词（可选，需配置 API Key）

## 十、确认记录

| 日期 | 确认人 | 结论 | 备注 |
| --- | --- | --- | --- |
| 2026-12-13 | B（zihen-wang） | 出题边界：题库出主问题 + 追问个性化 | 通过 |
| 2026-12-14 | B（zihen-wang） | 存储采用 `interview_sessions.materials_json` + v3 迁移 | PR #7 |
| 2026-12-14 | A | 输入区、localStorage、清空材料 | PR #11 |
| 2026-12-15 | Frankjiaozi | 文档需与实现对齐（存储方式、OpenAPI 生成方式、注入路径） | PR #12 审核意见，已修订 |
| 2026-12-15 | B（zihen-wang） | 追问 / 评分透传材料，读取层归一 summary，补 mock 单测 | PR #15（B-3）、PR #16（B-4） |

---

> 本文档与设计说明一起，作为需求 #4 的协作依据。主体实现与两处透传均已合并（PR #15 / #16），服务端端到端验证已通过；剩余 D 的页面级 E2E 证据与真实模型追问验证（可选）。
