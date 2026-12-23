# RAG retrieval baseline evaluation

D-side evaluation harness for Issue #37. It does not change the production retriever.

## Files

- `gold-set.json`：80 条评估查询（v3），标注岗位、类别、期望章节、可接受章节和不相关章节；另含 12 条生产形态查询。v3 审计了 `production-all-answers` 的多主题标签。当前基于 `df6da00` 的 25 个知识章节。
- `baseline.json`：2026-12-21 记录的 Phase 0 基线和冻结条件（60 条）。
- `baseline-phase2.json`：2026-12-22 记录的 Phase 2 预冻结基线（80 条，v2 原始标签，保留作审计对照）。
- `baseline-phase2-revised.json`：2026-12-22 记录的 Phase 2 标签审计修订基线（80 条，v3，词法实现）。
- `baseline-bm25-v3.json`：2026-12-22 记录的 Phase 2 BM25 基线（80 条，v3，PR #53 合并后的纯 JS BM25 实现）。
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

v3 标签审计：`production-all-answers` 的查询由三个不同章节的回答拼接而成。当前保留第一个回答对应的章节为主 expected，把另外两个真实相关主题从 `irrelevant` 移到 `acceptable`；因此 strict 指标只统计主 expected，relaxed 指标同时接受另外两个主题。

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

当前 `df6da00` 的 25 章节；下列包含词法历史基线与 #53 合并后的 BM25 基线：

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

Phase 2（80 条，v2 原始标签，预冻结，保留作审计对照）：

```text
strict Hit@1 = 0.9375
strict Hit@3 = 1.0000
strict MRR   = 0.9688
relaxed Hit@1 = 0.9375
relaxed Hit@3 = 1.0000
relaxed MRR   = 0.9688
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.5521
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.3750
```

Phase 2 标签审计修订（80 条，v3，历史词法基线）：

```text
strict Hit@1 = 0.9375
strict Hit@3 = 1.0000
strict MRR   = 0.9688
relaxed Hit@1 = 0.9844
relaxed Hit@3 = 1.0000
relaxed MRR   = 0.9922
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.5031
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.3750
```

Phase 2 BM25（80 条，v3，#53 合入后的当前实现，尚未冻结阈值）：

```text
strict Hit@1 = 0.9531
strict Hit@3 = 1.0000
strict MRR   = 0.9740
relaxed Hit@1 = 1.0000
relaxed Hit@3 = 1.0000
relaxed MRR   = 1.0000
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.1789
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.0000
```

详细值和失败查询 ID 见 `baseline.json`、`baseline-phase2.json`、`baseline-phase2-revised.json`、`baseline-bm25-v3.json` 与 `docs/02-ai-and-knowledge/rag-retrieval-evaluation.md`。`baseline-bm25-v3.json` 是当前指标快照，不是冻结门槛。

## Limits

- 当前知识库只有 25 个章节；Issue #36 扩充后必须扩展查询、重新核对 ID 并重跑。
- v3 只做标签审计，不改变检索算法；`production-all-answers` 的 strict 仍只认主 expected，relaxed 才认另外两个主题。
- 当前检索实现已切到 #53 的纯 JS BM25；FTS5、向量、模型设置和契约迁移仍不在当前范围，后续由 B 另提独立 PR。
- BM25 v3 的 strict 未命中仍是 `P18`、`W18`、`Q18`（三者 top1 是 v3 的 acceptable 主题，relaxed 已全部命中）；多来源 `W15` 仍未让全部期望章节进入 top3。
- 目标阈值尚未冻结；C 同意“不退化”方向，但噪声阈值暂定，需等 #36 扩充知识库和题目后再定。
- 当前评估只做结构断言和指标输出，不做阈值门禁。
