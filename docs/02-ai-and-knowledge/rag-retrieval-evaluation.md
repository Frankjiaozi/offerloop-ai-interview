# RAG 检索评估基线与阈值（Issue #37）

> D 侧评估记录（Phase 0：2026-12-21；Phase 2：2026-12-22；Phase 2 标签审计：2026-12-22；Phase 2 BM25：2026-12-22）
> 代码/知识库基线：`df6da00`（25 个知识章节）；Phase 2 未改变知识章节；BM25 实现已随 PR #53 合并到 `1a5676d`
> 状态：**Phase 0 基线已冻结；Phase 2 原始标签保留作审计对照；Phase 2 标签审计修订（v3）已记录；PR #53 的纯 JS BM25 已合并并在 v3 金标上重跑；目标阈值待 #36 扩充后由 C/B 确认**

## 1. 范围

本评估面向岗位知识检索，覆盖精确问法、同义改写、错别字、无关问题、跨岗位干扰、多来源查询，以及生产调用形态（题目+referencePoints、题目+回答、全部回答）。当前 `src/server/rag/retriever.ts` 已随 #53 使用纯 JS BM25；本评估不改代码、契约、数据库或模型设置。

D 负责金标评估集、回归脚本、指标记录和异常路径证据；C 负责检索策略、同义词/融合与质量评估；B 负责平台、持久化、设置、契约、CI 和失败回退。

评估文件：

- 金标集：[tests/rag-eval/gold-set.json](../../tests/rag-eval/gold-set.json)（Phase 2，v3，80 条；含标签审计）
- Phase 0 冻结基线：[tests/rag-eval/baseline.json](../../tests/rag-eval/baseline.json)（60 条）
- Phase 2 原始基线：[tests/rag-eval/baseline-phase2.json](../../tests/rag-eval/baseline-phase2.json)（80 条，v2 原始标签）
- Phase 2 标签审计基线：[tests/rag-eval/baseline-phase2-revised.json](../../tests/rag-eval/baseline-phase2-revised.json)（80 条，v3，词法实现）
- Phase 2 BM25 基线：[tests/rag-eval/baseline-bm25-v3.json](../../tests/rag-eval/baseline-bm25-v3.json)（80 条，v3，#53 合并后的 BM25 实现）
- 回归评估用例：[tests/rag-eval/rag-baseline.test.ts](../../tests/rag-eval/rag-baseline.test.ts)
- 使用说明：[tests/rag-eval/README.md](../../tests/rag-eval/README.md)

## 2. 金标集

### 2.1 查询构成

Phase 2 共 80 条查询：

| 类别 | 数量 |
| --- | ---: |
| exact | 25 |
| paraphrase | 12 |
| typo | 8 |
| irrelevant | 8 |
| cross-role | 8 |
| multi-source | 7 |
| production-reference | 4 |
| production-answer | 4 |
| production-all-answers | 4 |

其中 64 条有期望章节，16 条期望空结果。

### 2.2 Phase 2 新增内容

针对 C 对 Phase 0“全是短查询、负向样本只有 8 条”的意见，v2 新增：

- **12 条生产形态查询**，每个岗位 3 条：
  - `question+referencePoints`：题目和参考要点拼接，对应 `createInterview` 的检索形态；
  - `question+answer`：题目和候选人回答拼接，对应回答处理的检索形态；
  - `all-answers`：多个回答拼接，对应报告生成时的检索形态。
- **8 条额外负向查询**：4 条无关问题 + 4 条跨岗位问题，使负向样本从 8 条增加到 16 条，降低 1/8 粒度对 `noAnswerFalsePositiveRate` 的影响。

每条查询标注：

- 岗位；
- 期望章节 ID 和可接受相关章节 ID；
- 不相关章节 ID；
- 是否期望空结果；
- 生产形态查询额外标注 `shape`。

### 2.3 v3 标签审计（2026-12-22）

C 在 #53 指出 `production-all-answers` 查询包含多个主题回答、但金标只标了一个期望章节。D 复核了 `J18`、`P18`、`W18`、`Q18` 的实际检索结果：

- 查询由三个不同章节的回答拼接；BM25/当前词法的 top1 经常落在查询内另一个真实相关主题上，不是无关片段。
- 原 v2 把其他两个主题放在 `irrelevantChapterIds`，会错误抬高 `irrelevantInjectionRate`，并把本应可接受的命中记成 strict miss。
- v3 保留第一个回答的章节为主 expected，把另外两个真实相关主题从 `irrelevant` 移到 `acceptable`；`J18`、`P18`、`W18`、`Q18` 都按此规则修正。
- v3 不改查询文本、类别、知识库或检索算法；strict Hit@1 仍只认主 expected，relaxed 指标同时认另外两个 acceptable 章节。

这次标签审计是 D 对 #53 指标复核的一部分，不是为了让 BM25 指标变好而改金标；原始 v2 结果保留在 `baseline-phase2.json`，修订结果单独记录在 `baseline-phase2-revised.json`。

金标集按当前 25 个章节建立。Issue #36 扩充知识库后，必须扩展查询、重新核对章节 ID 并重跑，不能用当前 25 章节的指标替代扩充后的最终验收。

## 3. 基线指标

在 `df6da00` 上使用 Phase 2 词法实现与 #53 BM25、top3、单进程内存 SQLite 评估：

| 指标 | Phase 0（60 条，已冻结） | Phase 2 原始（80 条，v2） | Phase 2 修订（80 条，v3，词法） | Phase 2 BM25（80 条，v3，#53） |
| --- | ---: | ---: | ---: | ---: |
| Strict Hit@1 | 0.9808 | 0.9375 | 0.9375 | 0.9531 |
| Strict Hit@3 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| Strict MRR | 0.9904 | 0.9688 | 0.9688 | 0.9740 |
| Relaxed Hit@1 | 0.9808 | 0.9375 | 0.9844 | 1.0000 |
| Relaxed Hit@3 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| Relaxed MRR | 0.9904 | 0.9688 | 0.9922 | 1.0000 |
| multiSource allExpectedAt3 | 0.8571 | 0.8571 | 0.8571 | 0.8571 |
| irrelevantInjectionRate | 0.4959 | 0.5521 | 0.5031 | 0.1789 |
| crossRoleLeakageRate | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| noAnswerFalsePositiveRate | 0.3750 | 0.3750 | 0.3750 | 0.0000 |

补充：

- Phase 0 的 8 条期望空结果中有 3 条返回结果：`J13`、`P13`、`Q14`。
- Phase 2 原始标签的 16 条期望空结果中有 6 条返回结果：`J13`、`P13`、`Q14`、`J19`、`P20`、`W20`；v3 标签审计不改变这些负向样本，`noAnswerFalsePositiveRate` 仍为 0.3750。
- Phase 2 原始 Hit@1 未命中：`W11`、`P18`、`W18`、`Q18`；其中 `P18`、`W18`、`Q18` 是 `all-answers` 生产形态查询。v3 给这三条补上其他真实相关主题为 acceptable 后，strict 仍不变（主 expected 未变），relaxed Hit@1 只未命中 `W11`。
- BM25 在 v3 下 strict Hit@1 未命中仍为 `P18`、`W18`、`Q18`（top1 是 v3 的 acceptable 主题，relaxed 全部命中）；16 条负向查询全部返回空结果。
- 多来源查询中 `W15` 未让所有期望章节同时出现在 top3；BM25 也未改善该指标。
- 以上“空结果误命中”仍是同岗位内的无关片段，不是跨岗位泄漏。
- `crossRoleLeakageRate` 当前恒为 0，是因为检索 SQL 先按 `role_id` 过滤岗位；跨岗位干扰的实际影响体现在 `noAnswerFalsePositiveRate`，不能只看跨岗位泄漏率。
- 延迟（本地微基准，不能当端到端 SLA）：Phase 2 原始基线中位数约 0.15 ms、P95 约 0.34 ms、单次 max 约 20 ms；BM25 v3 同机复跑中位数约 0.15 ms、P95 约 0.37 ms、单次 max 约 7.6 ms。v3 修订基线见 `baseline-phase2-revised.json`，BM25 见 `baseline-bm25-v3.json`。

## 4. 结果解读

Phase 0 的短查询命中率较高；补入生产形态查询后，strict Hit@1 从 0.9808 降到 0.9375，说明长回答/全部回答场景下噪声更明显，符合 C 的担心。v3 标签审计后 strict 仍为 0.9375，relaxed Hit@1 升到 0.9844、irrelevantInjectionRate 降到 0.5031；这些变化来自纠正 all-answers 的多主题标签，不代表检索实现变好。

#53 的纯 JS BM25 在 v3 上把 strict Hit@1 提到 0.9531、strict MRR 提到 0.9740，relaxed Hit@1/MRR 达到 1.0000，irrelevantInjectionRate 降到 0.1789，16 条负向查询全部返回空结果。BM25 的主要残余问题是：

- strict 仍未命中 `P18`、`W18`、`Q18`；它们的 top1 是 v3 的 acceptable 主题，不是无关片段；
- 多来源查询 `W15` 仍未让所有期望章节进入 top3，`multiSource allExpectedAt3` 仍是 0.8571；
- 当前只有 25 个知识章节，#36 扩充后指标会变化。

因此后续阈值/多样性改造至少要证明：

1. 不降低 BM25 v3 的 strict Hit@1/Hit@3/MRR 和 relaxed 指标；
2. 继续抑制无关片段注入和空结果误命中；
3. 不破坏岗位隔离；
4. 多来源覆盖不退化；
5. 生产形态长查询不能只靠 top3 兜底。

## 5. C/B 已确认的 Phase 1 方向

C 在 #45 review 中确认：

- Phase 1 不上 FTS5；
- 不做向量；
- 不需要新模型设置、契约或数据库迁移；
- 先用 **纯 JS BM25 等价方案**处理噪声；
- 向量留到 Phase 1 之后根据评估结果再决定；
- 若后续涉及 FTS5/向量/模型设置，B 会另提契约/迁移/设置 PR。

B 对 #37 暂不做生产代码适配；D 不修改检索实现。#53 的纯 JS BM25 已合并到 main `1a5676d`，后续只记录评估和阈值，不改检索实现。

## 6. 目标阈值（未冻结）

Phase 0 的 D 建议目标不再直接视为最终门禁；C 同意“不退化”的方向，但明确噪声阈值暂定，需等 #36 扩充后再正式冻结：

| 指标 | Phase 0 D 建议（暂定方向） |
| --- | --- |
| Strict Hit@1 | 不低于 0.9808 |
| Strict Hit@3 | 不低于 1.0000 |
| Strict MRR | 不低于 0.9904 |
| multiSource allExpectedAt3 | 不低于 0.8571 |
| noAnswerFalsePositiveRate | ≤ 0.1250（最终值待定） |
| irrelevantInjectionRate | ≤ 0.3500（最终值待定） |
| crossRoleLeakageRate | = 0.0000 |

Phase 2 原始与 v3 修订的 strict Hit@1 都是 0.9375；v3 修订的 relaxed Hit@1 为 0.9844、irrelevantInjectionRate 为 0.5031。BM25 已在 v3 上重跑：strict Hit@1 0.9531、strict MRR 0.9740、relaxed Hit@1/MRR 1.0000、irrelevantInjectionRate 0.1789、noAnswerFalsePositiveRate 0.0000。是否把这些作为新基线门槛仍需 C/B 在 #36 扩充后决定；当前测试仍只输出指标，不做阈值门禁。

## 7. 未完成与限制

- 当前 80 条查询仍基于 25 个章节；Issue #36 扩充后要扩展到对应问题，并重标 expected/acceptable/irrelevant。
- 当前已记录词法 Phase 2 原始基线、v3 标签审计基线和 BM25 v3 基线；#53 已合并在 v3 金标上重跑，RRF/权重、阈值和异常路径仍需后续完成。
- 目标阈值尚未冻结；确认前不能宣布“混合检索通过”；当前只完成纯 JS BM25，向量/混合检索尚未开始。
- 本报告没有把真实模型追问、embedding 外部调用或线上 SLA 写成已验证。
- `crossRoleLeakageRate` 因检索 SQL 的岗位过滤在当前实现下恒为 0；跨岗位干扰以空结果误命中为准。

## 8. 下一步

1. 等 #36 扩充知识库后，D 扩展金标集、重新核对章节 ID / `knowledgeBaseCommit`，并在新金标上重跑 BM25；阈值、RRF/权重和异常路径届时再定。
2. C/B 基于 BM25 v3 与 #36 扩充后的新基线决定是否调整阈值；D 输出对比和失败样本。
3. 向量/混合检索尚未开始，作为 #36 之后的后续阶段，不在当前验收承诺内。
4. 最终验收时补无 provider、mock、超时/失败、跨岗位、空结果等异常路径证据。
