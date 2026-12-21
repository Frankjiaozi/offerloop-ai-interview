# RAG 检索评估基线与阈值（Issue #37）

> D 侧基线记录（2026-12-21）
> 代码/知识库基线：`df6da00`（25 个知识章节）
> 状态：**基线已冻结；目标阈值待 C/B 确认；尚未引入 FTS5/BM25、向量或混合检索**

## 1. 范围

本评估面向岗位知识检索，覆盖精确问法、同义改写、错别字、无关问题、跨岗位干扰和多来源查询。当前只评估 `src/server/rag/retriever.ts` 的纯词法实现，不改代码、契约、数据库或模型设置。

D 负责金标评估集、回归脚本、指标记录和异常路径证据；C 负责检索策略、同义词/融合与质量评估，B 负责 FTS5、迁移、向量持久化、设置、契约、CI 和失败回退。

评估文件：

- 金标集：[tests/rag-eval/gold-set.json](../tests/rag-eval/gold-set.json)
- 冻结基线：[tests/rag-eval/baseline.json](../tests/rag-eval/baseline.json)
- 回归评估用例：[tests/rag-eval/rag-baseline.test.ts](../tests/rag-eval/rag-baseline.test.ts)
- 使用说明：[tests/rag-eval/README.md](../tests/rag-eval/README.md)

## 2. 金标集

当前 60 条查询：

| 类别 | 数量 |
| --- | ---: |
| exact | 25 |
| paraphrase | 12 |
| typo | 8 |
| irrelevant | 4 |
| cross-role | 4 |
| multi-source | 7 |

其中 52 条有期望章节，8 条期望空结果。每条查询标注：

- 岗位；
- 期望章节 ID 和可接受相关章节 ID；
- 不相关章节 ID；
- 是否期望空结果。

金标集按当前 25 个章节建立。Issue #36 扩充知识库后，必须扩展查询、重新核对章节 ID 并重跑，不能用当前 25 章节的指标替代扩充后的最终验收。

## 3. 基线指标

在 `df6da00` 上使用当前词法检索、top3、单进程内存 SQLite 评估：

| 指标 | 基线 |
| --- | ---: |
| Strict Hit@1 | 0.9808 |
| Strict Hit@3 | 1.0000 |
| Strict MRR | 0.9904 |
| Relaxed Hit@1 | 0.9808 |
| Relaxed Hit@3 | 1.0000 |
| Relaxed MRR | 0.9904 |
| multiSource allExpectedAt3 | 0.8571 |
| irrelevantInjectionRate | 0.4959 |
| crossRoleLeakageRate | 0.0000 |
| noAnswerFalsePositiveRate | 0.3750 |

补充：

- 8 条期望空结果查询中有 3 条返回了结果：`J13`、`P13`、`Q14`。
- Hit@1 唯一未命中的是 `W11`（“React 列表卡屯怎么处理”）。
- 多来源查询中 `W15` 未让所有期望章节同时出现在 top3。
- 以上“空结果误命中”仍是同岗位内的无关片段，不是跨岗位泄漏；角色隔离指标为 0。
- 延迟（本地微基准，不能当端到端 SLA）：中位数约 0.13 ms、P95 约 0.39 ms；单次 max 约 6.5 ms。

## 4. 结果解读

当前词法检索的命中率已经很高，但这是关键词重叠较多导致的；不能因此认为混合检索没有必要。真正明显的弱点是：

- 期望空结果时仍有 37.5% 返回内容；
- 返回结果中约 49.6% 属于标注的不相关章节；
- 多来源查询无法保证全部期望章节进入 top3。

因此后续混合检索或阈值/多样性改造，至少要证明：

1. 不降低 strict Hit@1/Hit@3/MRR；
2. 降低无关片段注入和空结果误命中；
3. 不破坏岗位隔离；
4. 多来源覆盖不退化。

## 5. 目标阈值（D 建议，待 C/B 确认）

以下只是 D 基于当前基线提出的建议，尚未冻结；可在 C/B 确认 FTS5/向量方案后调整：

| 指标 | 建议目标 |
| --- | --- |
| Strict Hit@1 | 不低于 0.9808 |
| Strict Hit@3 | 不低于 1.0000 |
| Strict MRR | 不低于 0.9904 |
| multiSource allExpectedAt3 | 不低于 0.8571 |
| noAnswerFalsePositiveRate | ≤ 0.1250 |
| irrelevantInjectionRate | ≤ 0.3500 |
| crossRoleLeakageRate | = 0.0000 |

建议门禁口径：只有金标集证明混合检索至少改善无关片段/空结果误命中之一，且 strict Hit@1/Hit@3/MRR 不退化，才考虑把混合检索作为默认路径；否则保留词法回退。

## 6. 未完成与限制

- 当前只有 60 条查询，且基于 25 个章节；Issue #36 扩充后要扩展到 80～100 章节对应的问题，并重标 expected/acceptable/irrelevant。
- 当前只记录了词法基线；FTS5/BM25、向量、RRF/权重、embedding provider、mock/离线回退和异常路径均未实现或验收。
- FTS5 是否需要数据库迁移、是否新增向量持久化/模型设置、是否启用向量默认路径，需 C/B 先给结论；D 不修改这些实现。
- 本报告没有把真实模型追问、embedding 外部调用或线上 SLA 写成已验证。
- 目标阈值尚未经 C/B 确认；确认前不能据此宣布“混合检索通过”。

## 7. 下一步

1. C/B 确认是否使用 FTS5/BM25、向量存储/模型设置及是否需要契约/迁移 PR。
2. C/B 确认第 5 节阈值或给出替代值。
3. #36 扩充知识库后，D 扩展金标集并重跑基线。
4. C/B 落地词法/向量/混合方案后，D 用同一评估集输出对比，补无 provider、mock、超时/失败、跨岗位、空结果等异常路径证据，提交最终验收报告。
