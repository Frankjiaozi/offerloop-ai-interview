# RAG retrieval baseline evaluation

D-side evaluation harness for Issue #37. It does not change the production retriever.

## Files

- `gold-set.json`：80 条评估查询（v2），标注岗位、类别、期望章节、可接受章节和不相关章节；另含 12 条生产形态查询。当前基于 `df6da00` 的 25 个知识章节。
- `baseline.json`：2026-12-21 记录的 Phase 0 基线和冻结条件（60 条）。
- `baseline-phase2.json`：2026-12-22 记录的 Phase 2 预冻结基线（80 条，含生产形态查询和扩大的负向样本）。
- `rag-baseline.test.ts`：在当前检索实现上读取金标集并输出指标；不执行阈值判定。

## Run

```powershell
corepack pnpm exec vitest run tests/rag-eval/rag-baseline.test.ts
```

也可以直接跑全量测试；这个评估用例也会包含在内。

## Gold set categories

- `exact`：直接问法；
- `paraphrase`：同义改写；
- `typo`：错别字或缩写输入；
- `irrelevant`：与岗位知识无关的问题；
- `cross-role`：当前岗位知识库中不应命中的其他岗位问题；
- `multi-source`：需要两个章节来源的问题；
- `production-reference`：题目 + referencePoints（`question+referencePoints`）；
- `production-answer`：题目 + 候选人回答（`question+answer`）；
- `production-all-answers`：全部回答拼接（`all-answers`）。

当前 80 条：25 exact、12 paraphrase、8 typo、8 irrelevant、8 cross-role、7 multi-source、4 production-reference、4 production-answer、4 production-all-answers；其中 64 条有期望章节，16 条为期望空结果。

## Metrics

- **Strict Hit@1 / Hit@3**：top1/top3 至少出现一个 `expectedChapterIds`。
- **Relaxed Hit@1 / Hit@3**：top1/top3 至少出现一个 expected 或 acceptable 章节。
- **MRR**：第一个相关章节排名的倒数；strict 和 relaxed 分别统计。
- **multiSource.allExpectedAt3**：多来源查询的期望章节是否全部出现在 top3。
- **irrelevantInjectionRate**：返回结果中属于 `irrelevantChapterIds` 的比例。
- **crossRoleLeakageRate**：返回结果岗位与查询岗位不一致的比例（当前应为 0）。
- **noAnswerFalsePositiveRate**：16 条期望空结果的查询中，返回任意结果的比例。
- **latency**：单进程、内存 SQLite、种子完成后单次 `retrieveKnowledge` 的本地微基准；不是端到端 SLA。
- **crossRoleLeakageRate**：检索 SQL 先按 `role_id` 过滤岗位，因此当前恒为 0；跨岗位干扰通过 `noAnswerFalsePositiveRate` 体现。

## Current baseline

当前 `df6da00` 的 25 章节、本地词法检索：

Phase 0（60 条，冻结）：

```text
strict Hit@1 = 0.9808
strict Hit@3 = 1.0000
strict MRR   = 0.9904
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.4959
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.3750
```

Phase 2（80 条，预冻结，含生产形态查询）：

```text
strict Hit@1 = 0.9375
strict Hit@3 = 1.0000
strict MRR   = 0.9688
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.5521
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.3750
```

详细值和失败查询 ID 见 `baseline.json`、`baseline-phase2.json` 与 `docs/rag-retrieval-evaluation.md`。

## Limits

- 当前知识库只有 25 个章节；Issue #36 扩充后必须扩展查询、重新核对 ID 并重跑。
- 当前未改检索算法；C 已确认 Phase 1 先用纯 JS BM25，不上 FTS5、不做向量、不新增模型设置/契约/迁移；后续如要 FTS5/向量/模型设置，由 B 另提独立 PR。
- 目标阈值尚未冻结；C 同意“不退化”方向，但噪声阈值暂定，需等 Phase 2 生产形态查询 + #36 扩充后再定。
- 当前评估只做结构断言和指标输出，不做阈值门禁。
