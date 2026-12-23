# 知识库覆盖矩阵（Issue #36）

> D 侧维护。基线：`main` `9389e4f`（2026-12-23）；当前 53 个主题章节（Java 20 / Web 20 / Python 6 / QA 7），40 道主问题。
> 本文件按知识批次增量更新；本批完成 **Web 前端第一、二批**核对（#64、#66），Java 20 章与 Web 20 章已核对；Python/QA 和旧章节元数据仍按实际核对结果标注。

## 1. 当前进度

| 岗位 | 当前主题章节 | 阶段目标 | 主问题 | 已有主章节 | 仍缺主章节 | 本批状态 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Java 后端 | 20 | 20 | 10 | 10 / 10 | 0 | 已核对，达到 20 章阶段目标（#61） |
| Web 前端 | 20 | 20 | 10 | 10 / 10 | 0 | 已核对，达到 20 章阶段目标（#64/#66） |
| Python 算法 | 6 | 20 | 10 | 6 / 10 | 4 | 等 C 后续批次 |
| 质量保障 | 7 | 20 | 10 | 7 / 10 | 3 | 等 C 后续批次 |
| 合计 | 53 | 80 | 40 | 33 / 40 | 7 | Web 补齐 14 个新增章节（#64/#66） |

- 阶段目标先按每岗位 20 章、合计 80 章推进；25 章/岗位（100 章）作为后续质量允许时的增量。Java、Web 均已达到当前 20 章目标。
- 当前仍缺主章节的题目：Python `algo-02/05/08/10`；QA `qa-05/07/08`。Java、Web 均无主章节缺口。
- Java 10 个问题均至少有一个主章节和一个补充章节；Web 10 个问题均有主章节，Web 部分题目已有补充章节。
- 旧有 25 章中还没有显式来源/负责人元数据；本文件标为“待补”，在 #36 最终验收前由 C 补齐。
- 覆盖矩阵需要最终覆盖全部 40 题，并记录章节 ID、负责人、来源、对应题目和验收状态；当前已核对 Java 和 Web，Python/QA 尚未进入本文件核对。

## 2. Java 后端题目覆盖（两批已核对）

| 题目 ID | 考察主题 | 主章节 | 补充章节 | 覆盖状态 |
| --- | --- | --- | --- | --- |
| `java-01` | ArrayList 与 LinkedList | 集合与复杂度 | Java 集合与并发容器 | 主 + 补充 |
| `java-02` | Spring 事务失效 | Spring 事务 | Spring 框架与原理；MySQL 事务与锁 | 主 + 补充 |
| `java-03` | MySQL 联合索引最左前缀 | MySQL 索引与优化 | MySQL 事务与锁；数据库设计与优化实践 | 主 + 补充 |
| `java-04` | 高并发库存扣减 | 高并发扣减 | MySQL 事务与锁；消息队列与幂等消费；并发编程与线程池；Java 集合与并发容器；分布式一致性与补偿；Redis 实战与数据结构；服务治理与高可用；数据库设计与优化实践；系统设计与架构取舍 | 主 + 补充 |
| `java-05` | 线上 P99 排查 | 排障与可观测性 | JVM 内存与垃圾回收；并发编程与线程池；服务治理与高可用 | 主 + 补充 |
| `java-06` | 后端项目表达与复盘 | 项目表达与复盘 | 系统设计与架构取舍 | 主 + 补充 |
| `java-07` | Redis 穿透/击穿/雪崩 | 缓存一致性 | Redis 实战与数据结构 | 主 + 补充 |
| `java-08` | 技术方案分歧与协作 | 行为面试：协作与冲突 | 工程沟通与决策记录 | 主 + 补充 |
| `java-09` | 消息消费重复与幂等 | 消息队列与幂等消费 | 高并发扣减；分布式一致性与补偿 | 主 + 补充 |
| `java-10` | JVM GC 与 Full GC 排查 | JVM 内存与垃圾回收 | 排障与可观测性 | 主 + 补充 |

## 3. Java 章节登记

| 章节 ID | 章节标题 | 对应题目 | 来源 | 负责人 | 验收状态 |
| --- | --- | --- | --- | --- | --- |
| `java-backend-89e90aaf7a02` | 集合与复杂度 | `java-01` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-c30b60e26ff8` | Spring 事务 | `java-02` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-449580e69e84` | MySQL 索引与优化 | `java-03` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-7fb9bd41560f` | 缓存一致性 | `java-07` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-c69b751a6471` | 高并发扣减 | `java-04` 主、`java-09` 补 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-3cce78bda224` | 排障与可观测性 | `java-05` 主、`java-10` 补 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `java-backend-10711b1f791a` | JVM 内存与垃圾回收 | `java-10` 主、`java-05` 补 | [Oracle JVMS SE 21](https://docs.oracle.com/javase/specs/jvms/se21/html/index.html)；[Oracle GC Tuning](https://docs.oracle.com/en/java/javase/21/gctuning/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-5e02847fe9f5` | 消息队列与幂等消费 | `java-09` 主、`java-04` 补 | [Kafka Docs](https://kafka.apache.org/documentation/)；[RabbitMQ Docs](https://www.rabbitmq.com/docs) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-40f7c74fb017` | MySQL 事务与锁 | `java-02/03/04` 补 | [MySQL Isolation](https://dev.mysql.com/doc/refman/8.0/en/innodb-transaction-isolation-levels.html)；[MySQL Locking](https://dev.mysql.com/doc/refman/8.0/en/innodb-locking.html) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-02f2ea1eabe9` | Spring 框架与原理 | `java-02` 补 | [Spring Framework Reference](https://docs.spring.io/spring-framework/reference/index.html) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-dd2d0bdbc5f1` | 项目表达与复盘 | `java-06` 主 | [The Muse: STAR Method](https://www.themuse.com/advice/star-interview-method)；C 侧整理 | processguo | 章节/映射已核对；来源链接人工确认待补（二手来源） |
| `java-backend-ff9f36ed6183` | 行为面试：协作与冲突 | `java-08` 主 | 《关键对话：如何高效能沟通》（Kerry Patterson 等）；C 侧整理 | processguo | 章节/映射已核对；来源链接人工确认待补（书籍来源） |
| `java-backend-0c5a5e1d6b56` | 并发编程与线程池 | `java-04`、`java-05` 补 | [Java SE 21: ThreadPoolExecutor](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html)；《Java Concurrency in Practice》 | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-38abbfa40d70` | Java 集合与并发容器 | `java-01`、`java-04` 补 | [Java SE 21: ConcurrentHashMap](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html)；[Java SE 21: Collections](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-09eaf92ea62d` | 分布式一致性与补偿 | `java-04`、`java-09` 补 | 《Designing Data-Intensive Applications》；[Azure: Saga pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-f16eb3dcf9d0` | Redis 实战与数据结构 | `java-04`、`java-07` 补 | [Redis: Data types](https://redis.io/docs/latest/develop/data-types/)；[Redis: Distributed locks](https://redis.io/docs/latest/develop/use-patterns/distributed-locks/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-6f94a3d91093` | 服务治理与高可用 | `java-04`、`java-05` 补 | [Azure: Retry](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry)；[Circuit Breaker](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)；[Bulkhead](https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-9b50f5d41419` | 数据库设计与优化实践 | `java-03`、`java-04` 补 | [MySQL 8.0 Optimization](https://dev.mysql.com/doc/refman/8.0/en/optimization.html)；[Use The Index, Luke!](https://use-the-index-luke.com/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-b5a563144e01` | 系统设计与架构取舍 | `java-04`、`java-06` 补 | 《Designing Data-Intensive Applications》；[AWS Well-Architected](https://aws.amazon.com/architecture/well-architected/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `java-backend-6c855c8e655f` | 工程沟通与决策记录 | `java-08` 补 | [Michael Nygard: Documenting Architecture Decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)；[ADR](https://adr.github.io/) | processguo | 章节/映射已核对；来源链接人工确认待补 |

## 4. Web 前端题目覆盖（第一、二批已核对）

| 题目 ID | 考察主题 | 主章节 | 补充章节 | 覆盖状态 |
| --- | --- | --- | --- | --- |
| `frontend-01` | 事件循环与异步执行 | 事件循环 | JavaScript 异步与 Promise | 主 + 补充 |
| `frontend-02` | React 状态更新与闭包 | React 状态更新 | React 渲染与组件设计 | 主 + 补充 |
| `frontend-03` | 从 URL 到页面可交互 | 浏览器渲染 | 前端可观测性与故障排查；HTTP、缓存与 CDN；性能指标、测量与优化方法 | 主 + 补充 |
| `frontend-04` | React 列表性能优化 | 性能优化 | React 渲染与组件设计；性能指标、测量与优化方法；可访问性与响应式设计 | 主 + 补充 |
| `frontend-05` | 同源、CORS 与 CSRF | Web 安全 | HTTP、缓存与 CDN；浏览器安全与跨域实战 | 主 + 补充 |
| `frontend-06` | 前端项目架构、结果与复盘 | 项目表达与复盘 | 实时协作与状态同步；前端架构与状态管理；前端测试与质量保障；可访问性与响应式设计；设计系统与组件协作 | 主 + 补充 |
| `frontend-07` | 构建、缓存与发布 | 工程化与发布 | 前端可观测性与故障排查；HTTP、缓存与 CDN；构建工具与模块化；前端测试与质量保障 | 主 + 补充 |
| `frontend-08` | 上线前需求与风险沟通 | 行为面试：优先级与风险沟通 | — | 主 |
| `frontend-09` | 线上偶发白屏排查 | 前端可观测性与故障排查 | — | 主 |
| `frontend-10` | 多人实时状态同步 | 实时协作与状态同步 | 前端架构与状态管理 | 主 + 补充 |

## 5. Web 章节登记（20 章）

| 章节 ID | 章节标题 | 对应题目 | 来源 | 负责人 | 验收状态 |
| --- | --- | --- | --- | --- | --- |
| `web-frontend-9683c6565c1e` | 事件循环 | `frontend-01` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-02222336e372` | React 状态更新 | `frontend-02` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-a975414968a4` | 浏览器渲染 | `frontend-03` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-70dbf0e197de` | 性能优化 | `frontend-04` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-bf710b8d41d6` | Web 安全 | `frontend-05` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-2c3e31fb13b5` | 工程化与发布 | `frontend-07` 主 | 待补 | 待补 | 已有覆盖；元数据待补 |
| `web-frontend-37343aaafbe9` | JavaScript 异步与 Promise | `frontend-01` 补 | [MDN: Event loop](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop)；[MDN: Promise](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-416dc3b20538` | React 渲染与组件设计 | `frontend-02`、`frontend-04` 补 | [React: Render and Commit](https://react.dev/learn/render-and-commit)；[React: Keeping Components Pure](https://react.dev/learn/keeping-components-pure)；[React: You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-b6f6262da12b` | 前端可观测性与故障排查 | `frontend-09` 主、`frontend-03/07` 补 | [MDN: Window error event](https://developer.mozilla.org/en-US/docs/Web/API/Window/error_event)；[MDN: unhandledrejection](https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event)；[web.dev: Web Vitals](https://web.dev/articles/vitals) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-022de637dadb` | 实时协作与状态同步 | `frontend-10` 主、`frontend-06` 补 | [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)；[Yjs Docs](https://docs.yjs.dev/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-71c4b624ee96` | 项目表达与复盘 | `frontend-06` 主 | [The Muse: STAR Method](https://www.themuse.com/advice/star-interview-method)；C 侧整理 | processguo | 章节/映射已核对；来源链接人工确认待补（二手来源） |
| `web-frontend-176244228f18` | 行为面试：优先级与风险沟通 | `frontend-08` 主 | 《关键对话：如何高效能沟通》（Kerry Patterson 等）；《Shape Up》（Ryan Singer）；C 侧整理 | processguo | 章节/映射已核对；来源链接人工确认待补（书籍来源） |
| `web-frontend-e24a51fe7c6b` | HTTP、缓存与 CDN | `frontend-03/05/07` 补 | [MDN: HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)；[web.dev: HTTP cache](https://web.dev/articles/http-cache)；[RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-c0de6199f232` | 前端架构与状态管理 | `frontend-06/10` 补 | [React: Managing State](https://react.dev/learn/managing-state)；[React: Sharing State Between Components](https://react.dev/learn/sharing-state-between-components)；[TanStack Query Documentation](https://tanstack.com/query/latest) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-0ee89d52999e` | 性能指标、测量与优化方法 | `frontend-03/04` 补 | [web.dev: Web Vitals](https://web.dev/articles/vitals)；[Chrome DevTools: Performance panel](https://developer.chrome.com/docs/devtools/performance/overview) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-02caee4cbe6e` | 构建工具与模块化 | `frontend-07` 补 | [Vite Guide](https://vite.dev/guide/)；[MDN: JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)；[webpack Concepts](https://webpack.js.org/concepts/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-28d5e40f3462` | 浏览器安全与跨域实战 | `frontend-05` 补 | [MDN: CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)；[MDN: Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)；[OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-19d19cf67d14` | 前端测试与质量保障 | `frontend-06/07` 补 | [Testing Library Documentation](https://testing-library.com/docs/)；[Vitest Guide](https://vitest.dev/guide/)；[Playwright Documentation](https://playwright.dev/docs/intro) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-4c6bf109b35f` | 可访问性与响应式设计 | `frontend-04/06` 补 | [W3C WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)；[WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/) | processguo | 章节/映射已核对；来源链接人工确认待补 |
| `web-frontend-d4b85dec7a2b` | 设计系统与组件协作 | `frontend-06` 补 | [Storybook Documentation](https://storybook.js.org/docs)；[Atomic Design](https://atomicdesign.bradfrost.com/) | processguo | 章节/映射已核对；来源链接人工确认待补 |

来源核对备注：

- 官方/规范来源：Oracle、Kafka、RabbitMQ、Spring、MySQL、Redis、Microsoft Azure、AWS、MDN、React、web.dev、Yjs、TanStack Query、Chrome DevTools、Vite、webpack、OWASP、Testing Library、Vitest、Playwright、W3C、Storybook、RFC 9111；书籍与二手资料：The Muse、《关键对话》、《Shape Up》、《Java Concurrency in Practice》、《Designing Data-Intensive Applications》、Atomic Design。
- MySQL、The Muse 的页面曾对自动化请求返回 403；其余链接的可达性与人工确认仍统一标为待补，不能把“章节/映射已核对”理解为来源已验证。
- 上述新增 28 章（Java 14 + Web 14）的负责人均为 processguo；旧 25 章的来源/负责人元数据仍需 C 补齐。

## 6. 25 / 31 / 39 / 45 / 53 章中间基线（仅供观察）

D 在 `main` `9389e4f`（53 章）上用当前 v3 金标（80 条，标签仍只覆盖旧 25 章）独立复跑，并保留前几批记录：

| 指标 | 25 章 BM25 v3 | 31 章中间基线 | 39 章中间基线 | 45 章中间基线 | 53 章中间基线 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Strict Hit@1 | 0.9531 | 0.9219 | 0.9063 | 0.8906 | 0.8594 |
| Strict Hit@3 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.9844 |
| Strict MRR | 0.9740 | 0.9557 | 0.9479 | 0.9401 | 0.9167 |
| Relaxed Hit@1 | 1.0000 | 0.9688 | 0.9531 | 0.9375 | 0.9063 |
| Relaxed Hit@3 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.9844 |
| Relaxed MRR | 1.0000 | 0.9818 | 0.9740 | 0.9661 | 0.9427 |
| multiSource allExpectedAt3 | 0.8571 | 0.7143 | 0.5714 | 0.4286 | 0.4286 |
| irrelevantInjectionRate | 0.1789 | 0.1416 | 0.1017 | 0.0882 | 0.0634 |
| crossRoleLeakageRate | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| noAnswerFalsePositiveRate | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |

- 45 章中间基线 strict 未命中：`J07`、`J09`、`W08`、`J18`、`P18`、`W18`、`Q18`；multiSource 未命中：`J14`、`J15`、`W14`、`W15`。
- 53 章中间基线 strict 未命中：`J07`、`J09`、`W05`、`W08`、`W15`、`J18`、`P18`、`W18`、`Q18`；multiSource 未命中：`J14`、`J15`、`W14`、`W15`。
- 金标仍只标旧 25 章，新增章节会改变 IDF/排序；这里只记录中间观察值，不作为阈值或单个题目的最终判定，等 80 章后 D 扩展金标再重跑。
- 本表不对应冻结门槛；阈值仍等 #36 完全扩充后由 C/B 决定。

## 7. 后续维护规则

1. C 每批知识 PR 提供新增章节、来源、负责人和题目映射；D 对照实际 `knowledge/*.md` 与 `questions.ts` 核对后更新本矩阵。
2. 每批只把实际核对过的章节和题目标为“已核对”；未核对的岗位/章节保留“待补”，不提前标完成。
3. “章节/映射已核对”和“来源链接人工确认”分开记录，避免把来源可达性误解为已验证。
4. 旧 25 章的来源/负责人、仍缺主章节的 7 题和各岗位补充章节，在 #36 最终验收前补齐。
5. 四岗位达到 80 章后，D 扩展金标、更新 `knowledgeBaseCommit` 并重跑 BM25；阈值和向量/混合检索在后续阶段处理。
