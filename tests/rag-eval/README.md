# RAG retrieval baseline evaluation

D-side evaluation harness for Issue #37. It does not change the production retriever.

## Files

- `gold-set.json`：60 条评估查询，标注岗位、类别、期望章节、可接受章节和不相关章节。当前基于 `df6da00` 的 25 个知识章节。
- `baseline.json`：2026-12-21 记录的基线和冻结条件。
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
- `multi-source`：需要两个章节来源的问题。

当前 60 条：25 exact、12 paraphrase、8 typo、4 irrelevant、4 cross-role、7 multi-source；其中 52 条有期望章节，8 条为期望空结果。

## Metrics

- **Strict Hit@1 / Hit@3**：top1/top3 至少出现一个 `expectedChapterIds`。
- **Relaxed Hit@1 / Hit@3**：top1/top3 至少出现一个 expected 或 acceptable 章节。
- **MRR**：第一个相关章节排名的倒数；strict 和 relaxed 分别统计。
- **multiSource.allExpectedAt3**：多来源查询的期望章节是否全部出现在 top3。
- **irrelevantInjectionRate**：返回结果中属于 `irrelevantChapterIds` 的比例。
- **crossRoleLeakageRate**：返回结果岗位与查询岗位不一致的比例（当前应为 0）。
- **noAnswerFalsePositiveRate**：8 条期望空结果的查询中，返回任意结果的比例。
- **latency**：单进程、内存 SQLite、种子完成后单次 `retrieveKnowledge` 的本地微基准；不是端到端 SLA。

## Current baseline

当前 main `df6da00` 的 25 章节、本地词法检索：

```text
strict Hit@1 = 0.9808
strict Hit@3 = 1.0000
strict MRR   = 0.9904
multiSource allExpectedAt3 = 0.8571
irrelevantInjectionRate = 0.4959
crossRoleLeakageRate = 0.0000
noAnswerFalsePositiveRate = 0.3750
```

详细值和失败查询 ID 见 `baseline.json` 与 `docs/rag-retrieval-evaluation.md`。

## Limits

- 当前知识库只有 25 个章节；Issue #36 扩充后必须扩展查询、重新核对 ID 并重跑。
- 当前未改检索算法；后续 C/B 完成 FTS5/BM25、向量和混合检索后，用同一金标集对比。
- 目标阈值需 C/B 确认；本文件只冻结基线，不自行决定算法方案。
