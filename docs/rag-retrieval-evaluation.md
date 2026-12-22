# RAG 检索评估基线与阈值（Issue #37）

> D 侧评估记录（Phase 0：2026-12-21；Phase 2：2026-12-22）
> 代码/知识库基线：`df6da00`（25 个知识章节）；Phase 2 未改变知识章节
> 状态：**Phase 0 基线已冻结；Phase 2 评估集为预冻结；C/B 已确认 Phase 1 使用纯 JS BM25，不上 FTS5/向量、不加模型设置/契约/迁移；目标阈值待后续确认**

## 1. 范围

本评估面向岗位知识检索，覆盖精确问法、同义改写、错别字、无关问题、跨岗位干扰、多来源查询，以及生产调用形态（题目+referencePoints、题目+回答、全部回答）。当前只评估 `src/server/rag/retriever.ts` 的纯词法实现，不改代码、契约、数据库或模型设置。

D 负责金标评估集、回归脚本、指标记录和异常路径证据；C 负责检索策略、同义词/融合与质量评估；B 负责平台、持久化、设置、契约、CI 和失败回退。

评估文件：

- 金标集：[tests/rag-eval/gold-set.json](../tests/rag-eval/gold-set.json)（Phase 2，v2，80 条）
- Phase 0 冻结基线：[tests/rag-eval/baseline.json](../tests/rag-eval/baseline.json)（60 条）
- Phase 2 预冻结基线：[tests/rag-eval/baseline-phase2.json](../tests/rag-eval/baseline-phase2.json)（80 条）
- 回归评估用例：[tests/rag-eval/rag-baseline.test.ts](../tests/rag-eval/rag-baseline.test.ts)
- 使用说明：[tests/rag-eval/README.md](../tests/rag-eval/README.md)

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

金标集按当前 25 个章节建立。Issue #36 扩充知识库后，必须扩展查询、重新核对章节 ID 并重跑，不能用当前 25 章节的指标替代扩充后的最终验收。

## 3. 基线指标

在 `df6da00` 上使用当前词法检索、top3、单进程内存 SQLite 评估：

| 指标 | Phase 0（60 条，已冻结） | Phase 2（80 条，预冻结） |
| --- | ---: | ---: |
| Strict Hit@1 | 0.9808 | 0.9375 |
| Strict Hit@3 | 1.0000 | 1.0000 |
| Strict MRR | 0.9904 | 0.9688 |
| Relaxed Hit@1 | 0.9808 | 0.9375 |
| Relaxed Hit@3 | 1.0000 | 1.0000 |
| Relaxed MRR | 0.9904 | 0.9688 |
| multiSource allExpectedAt3 | 0.8571 | 0.8571 |
| irrelevantInjectionRate | 0.4959 | 0.5521 |
| crossRoleLeakageRate | 0.0000 | 0.0000 |
| noAnswerFalsePositiveRate | 0.3750 | 0.3750 |

补充：

- Phase 0 的 8 条期望空结果中有 3 条返回结果：`J13`、`P13`、`Q14`。
- Phase 2 的 16 条期望空结果中有 6 条返回结果：`J13`、`P13`、`Q14`、`J19`、`P20`、`W20`。
- Phase 2 Hit@1 未命中：`W11`、`P18`、`W18`、`Q18`；其中 `P18`、`W18`、`Q18` 是 `all-answers` 生产形态查询。
- 多来源查询中 `W15` 未让所有期望章节同时出现在 top3。
- 以上“空结果误命中”仍是同岗位内的无关片段，不是跨岗位泄漏。
- `crossRoleLeakageRate` 当前恒为 0，是因为检索 SQL 先按 `role_id` 过滤岗位；跨岗位干扰的实际影响体现在 `noAnswerFalsePositiveRate`，不能只看跨岗位泄漏率。
- 延迟（本地微基准，不能当端到端 SLA）：Phase 2 中位数约 0.15 ms、P95 约 0.34 ms；单次 max 约 20 ms。

## 4. 结果解读

Phase 0 的短查询命中率较高；补入生产形态查询后，strict Hit@1 从 0.9808 降到 0.9375，说明长回答/全部回答场景下噪声更明显，符合 C 的担心。主要弱点是：

- 期望空结果时仍有 37.5% 返回内容；
- 返回结果中约 55.2% 属于标注的不相关章节；
- 多来源查询无法保证全部期望章节进入 top3；
- 3 条 `all-answers` 生产形态查询的期望章节未进入 top1，虽然都进入了 top3。

因此后续纯 JS BM25 或阈值/多样性改造，至少要证明：

1. 不降低 strict Hit@1/Hit@3/MRR 的已冻结或待确认门槛，尤其是 Phase 2 生产形态查询；
2. 降低无关片段注入和空结果误命中；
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

B 对 #37 暂不做生产代码适配；D 不修改检索实现。

## 6. 目标阈值（未冻结）

Phase 0 的 D 建议目标不再直接视为最终门禁；C 同意“不退化”的方向，但明确噪声阈值暂定，需等生产形态查询补齐并等 #36 扩充后再正式冻结：

| 指标 | Phase 0 D 建议（暂定方向） |
| --- | --- |
| Strict Hit@1 | 不低于 0.9808 |
| Strict Hit@3 | 不低于 1.0000 |
| Strict MRR | 不低于 0.9904 |
| multiSource allExpectedAt3 | 不低于 0.8571 |
| noAnswerFalsePositiveRate | ≤ 0.1250（最终值待定） |
| irrelevantInjectionRate | ≤ 0.3500（最终值待定） |
| crossRoleLeakageRate | = 0.0000 |

Phase 2 的 strict Hit@1 已降到 0.9375，是否把它作为新基线门槛需 C/B 在 BM25 对比后决定；当前测试仍只输出指标，不做阈值门禁。

## 7. 未完成与限制

- 当前 80 条查询仍基于 25 个章节；Issue #36 扩充后要扩展到对应问题，并重标 expected/acceptable/irrelevant。
- 当前只记录了词法 Phase 2 基线；纯 JS BM25、RRF/权重、阈值和异常路径尚未实现或验收。
- 目标阈值尚未冻结；确认前不能宣布“混合检索通过”。
- 本报告没有把真实模型追问、embedding 外部调用或线上 SLA 写成已验证。
- `crossRoleLeakageRate` 因检索 SQL 的岗位过滤在当前实现下恒为 0；跨岗位干扰以空结果误命中为准。

## 8. 下一步

1. C 实现纯 JS BM25（不新增 FTS5/向量/模型设置），B/C 保持契约和迁移边界；D 用同一 80 条金标集重跑对比。
2. 对比后由 C/B 决定是否调整权重/阈值；D 输出 Phase 2 对比和失败样本。
3. #36 扩充知识库后，D 扩展金标集、重新核对章节 ID / `knowledgeBaseCommit` 并重跑。
4. 最终验收时补无 provider、mock、超时/失败、跨岗位、空结果等异常路径证据。
