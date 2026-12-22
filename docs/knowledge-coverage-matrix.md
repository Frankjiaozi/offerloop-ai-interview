# 知识库覆盖矩阵（Issue #36）

> D 侧维护。基线：`main` `ec470e3`（2026-12-22）；当前 31 个主题章节（Java 12 / Web 6 / Python 6 / QA 7），40 道主问题。
> 本文件按知识批次增量更新；本批只完成 **Java 后端第一批**核对，不把尚未核对的岗位或旧章节写成已验收。

## 1. 当前进度

| 岗位 | 当前主题章节 | 阶段目标 | 主问题 | 已有主章节 | 仍缺主章节 | 本批状态 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Java 后端 | 12 | 20 | 10 | 10 / 10 | 0 | **本批已核对**（#57，新增 6 章） |
| Web 前端 | 6 | 20 | 10 | 6 / 10 | 4 | 等 C 后续批次 |
| Python 算法 | 6 | 20 | 10 | 6 / 10 | 4 | 等 C 后续批次 |
| 质量保障 | 7 | 20 | 10 | 7 / 10 | 3 | 等 C 后续批次 |
| 合计 | 31 | 80 | 40 | 29 / 40 | 11 | Java 首批完成 |

- 阶段目标先按每岗位 20 章、合计 80 章推进；25 章/岗位（100 章）作为后续质量允许时的增量。
- 当前仍缺主章节的题目：Web `frontend-06/08/09/10`；Python `algo-02/05/08/10`；QA `qa-05/07/08`。Java 的 4 个缺口已由本批补齐。
- 旧有 25 章中还没有显式来源/负责人元数据；本文件先标为“待补”，在 #36 最终验收前由 C 补齐。
- 覆盖矩阵需要最终覆盖全部 40 题，并记录章节 ID、负责人、来源、对应题目和验收状态；本文件当前只完成 Java 首批的题目映射与章节登记。

## 2. Java 后端题目覆盖（首批已核对）

| 题目 ID | 考察主题 | 主章节 | 补充章节 | 核对状态 |
| --- | --- | --- | --- | --- |
| `java-01` | ArrayList 与 LinkedList | 集合与复杂度 | — | 已有主章节；补充待补 |
| `java-02` | Spring 事务失效 | Spring 事务 | Spring 框架与原理；MySQL 事务与锁 | 已有主章节 + 本批补充 |
| `java-03` | MySQL 联合索引最左前缀 | MySQL 索引与优化 | MySQL 事务与锁 | 已有主章节 + 本批补充 |
| `java-04` | 高并发库存扣减 | 高并发扣减 | MySQL 事务与锁；消息队列与幂等消费 | 已有主章节 + 本批补充 |
| `java-05` | 线上 P99 排查 | 排障与可观测性 | JVM 内存与垃圾回收 | 已有主章节 + 本批补充 |
| `java-06` | 后端项目表达与复盘 | 项目表达与复盘 | — | 本批补主章节 |
| `java-07` | Redis 穿透/击穿/雪崩 | 缓存一致性 | — | 已有主章节；补充待补 |
| `java-08` | 技术方案分歧与协作 | 行为面试：协作与冲突 | — | 本批补主章节 |
| `java-09` | 消息消费重复与幂等 | 消息队列与幂等消费 | 高并发扣减 | 本批补主章节 + 既有补充 |
| `java-10` | JVM GC 与 Full GC 排查 | JVM 内存与垃圾回收 | 排障与可观测性 | 本批补主章节 + 既有补充 |

本批补齐了 Java 的 `java-06`、`java-08`、`java-09`、`java-10` 四个原有主章节缺口；`java-02/03/04/05` 增加了新的补充来源。`java-01`、`java-06`、`java-07`、`java-08` 目前只有主章节，后续补第二来源；`java-02/03/04/05/09/10` 已有至少一个补充或第二章节。

## 3. Java 章节登记

| 章节 ID | 章节标题 | 对应题目 | 来源 | 负责人 | 验收状态 |
| --- | --- | --- | --- | --- | --- |
| `java-backend-89e90aaf7a02` | 集合与复杂度 | `java-01` | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-c30b60e26ff8` | Spring 事务 | `java-02` | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-449580e69e84` | MySQL 索引与优化 | `java-03` | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-7fb9bd41560f` | 缓存一致性 | `java-07` | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-c69b751a6471` | 高并发扣减 | `java-04` 主、`java-09` 补 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-3cce78bda224` | 排障与可观测性 | `java-05` 主、`java-10` 补 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-10711b1f791a` | JVM 内存与垃圾回收 | `java-10` 主、`java-05` 补 | [Oracle JVMS SE 21](https://docs.oracle.com/javase/specs/jvms/se21/html/index.html)；[Oracle GC Tuning](https://docs.oracle.com/en/java/javase/21/gctuning/) | processguo | Java 首批已核对 |
| `java-backend-5e02847fe9f5` | 消息队列与幂等消费 | `java-09` 主、`java-04` 补 | [Kafka Docs](https://kafka.apache.org/documentation/)；[RabbitMQ Docs](https://www.rabbitmq.com/docs) | processguo | Java 首批已核对 |
| `java-backend-40f7c74fb017` | MySQL 事务与锁 | `java-02/03/04` 补 | [MySQL Isolation](https://dev.mysql.com/doc/refman/8.0/en/innodb-transaction-isolation-levels.html)；[MySQL Locking](https://dev.mysql.com/doc/refman/8.0/en/innodb-locking.html) | processguo | Java 首批已核对 |
| `java-backend-02f2ea1eabe9` | Spring 框架与原理 | `java-02` 补 | [Spring Framework Reference](https://docs.spring.io/spring-framework/reference/index.html) | processguo | Java 首批已核对 |
| `java-backend-dd2d0bdbc5f1` | 项目表达与复盘 | `java-06` 主 | [The Muse: STAR Method](https://www.themuse.com/advice/star-interview-method)；C 侧整理 | processguo | Java 首批已核对（二手来源） |
| `java-backend-ff9f36ed6183` | 行为面试：协作与冲突 | `java-08` 主 | 《关键对话：如何高效能沟通》（Kerry Patterson 等）；C 侧整理 | processguo | Java 首批已核对（书籍来源） |

来源核对备注：

- Oracle、Kafka、RabbitMQ、MySQL、Spring 均是官方文档页；MySQL 与 The Muse 对自动化请求返回 403，浏览器人工确认仍待补。
- 项目表达与行为两章分别使用 The Muse 与书籍等二手来源，本批接受，后续建议补书籍版次/页码。
- 上述新增章节的负责人均为 processguo；旧 25 章的来源/负责人元数据仍需 C 补齐。

## 4. 31 章中间基线（仅供观察）

D 在 `main` `ec470e3`（31 章）上用当前 v3 金标（80 条，标签仍只覆盖旧 25 章）独立复跑：

| 指标 | 25 章 BM25 v3 | 31 章中间基线 |
| --- | ---: | ---: |
| Strict Hit@1 | 0.9531 | 0.9219 |
| Strict Hit@3 | 1.0000 | 1.0000 |
| Strict MRR | 0.9740 | 0.9557 |
| Relaxed Hit@1 | 1.0000 | 0.9688 |
| Relaxed Hit@3 | 1.0000 | 1.0000 |
| Relaxed MRR | 1.0000 | 0.9818 |
| multiSource allExpectedAt3 | 0.8571 | 0.7143 |
| irrelevantInjectionRate | 0.1789 | 0.1416 |
| crossRoleLeakageRate | 0.0000 | 0.0000 |
| noAnswerFalsePositiveRate | 0.0000 | 0.0000 |

- 31 章中间基线 strict 未命中：`J07`、`J18`、`P18`、`W18`、`Q18`；multiSource 未命中：`J14`、`W15`。
- 金标仍只标旧 25 章，新增 Java 章节会改变排序；因此这里只记录中间观察值，不作为阈值或 J07/J14 的最终判定，等 80 章后 D 扩展金标再重跑。
- 本表不对应冻结门槛；阈值仍等 #36 完全扩充后由 C/B 决定。

## 5. 后续维护规则

1. C 每批知识 PR 提供新增章节、来源、负责人和题目映射；D 对照实际 `knowledge/*.md` 与 `questions.ts` 核对后更新本矩阵。
2. 每批只把实际核对过的章节和题目标为“已核对”；未核对的岗位/章节保留“待补”，不提前标完成。
3. 旧 25 章的来源/负责人、仍缺主章节的 11 题和各岗位补充章节，在 #36 最终验收前补齐。
4. 四岗位达到 80 章后，D 扩展金标、更新 `knowledgeBaseCommit` 并重跑 BM25；阈值和向量/混合检索在后续阶段处理。
