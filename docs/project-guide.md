# OfferLoop 项目结构与文档导航

本文档说明仓库的主要目录职责，并提供分类后的文档入口。仓库总览、启动方式和功能说明以根目录的 [README.md](../README.md) 为准。

## 项目结构

```text
knowledge/             本地岗位知识库，启动或初始化数据时写入知识检索表
src/                   Next.js 页面、REST API、组件、共享契约和领域服务
services/voice-gateway/ 独立语音网关服务
public/                页面直接使用的静态资源
data/                  本地运行时数据
tests/                 单元、集成、契约和端到端测试
docs/                  项目设计、AI、开发过程和验收文档（不参与应用运行）
```

- `src/app/`：页面路由和 REST API 入口。
- `src/components/`：业务组件、面试 hooks 与设计原语。
- `src/contracts/`：按领域拆分的前后端共享 Zod 契约。
- `src/server/`：数据层、RAG、AI、语音与面试业务逻辑。
- `knowledge/`：本地知识库原始 Markdown 资料。
- `services/voice-gateway/`：语音识别与合成相关的独立服务。
- `tests/`：自动化测试；`tests/rag-eval/` 保存 RAG 评估数据和基线。

`docs/` 只用于工程说明、设计依据和验收记录，不被应用运行时读取。

## 项目设计与实现

| 文档 | 内容 |
| --- | --- |
| [architecture.md](01-project/architecture.md) | 系统架构、模块边界与演进方向 |
| [api-contract.md](01-project/api-contract.md) | 前后端 API 契约、字段和错误码 |
| [product-requirements-and-roadmap.md](01-project/product-requirements-and-roadmap.md) | 产品需求、功能责任与路线图 |
| [operations.md](01-project/operations.md) | 运行、配置、模型联调和外部服务手册 |
| [speech-gateway-runtime-config.md](01-project/speech-gateway-runtime-config.md) | 语音网关运行配置契约 |

## AI 与知识库

| 文档 | 内容 |
| --- | --- |
| [knowledge-coverage-matrix.md](02-ai-and-knowledge/knowledge-coverage-matrix.md) | 本地知识库覆盖矩阵 |
| [rag-retrieval-evaluation.md](02-ai-and-knowledge/rag-retrieval-evaluation.md) | RAG 检索评估基线及阈值 |
| [answer-structure-and-examples.md](02-ai-and-knowledge/answer-structure-and-examples.md) | 回答结构与优秀回答范例 |
| [materials-personalization-design.md](02-ai-and-knowledge/materials-personalization-design.md) | 简历、JD 与 RAG 个性化设计 |
| [materials-personalization-standards.md](02-ai-and-knowledge/materials-personalization-standards.md) | 材料个性化字段、接口、安全与测试标准 |

## 开发过程与验收

| 文档 | 内容 |
| --- | --- |
| [development-history.md](03-development/development-history.md) | 开发、测试与整改历史 |
| [testing-record.md](03-development/testing-record.md) | 测试记录与验收证据 |
| [bug-list.md](03-development/bug-list.md) | 缺陷与已知问题清单 |
| [team-collaboration.md](03-development/team-collaboration.md) | 分工、协作流程与 Git 约定 |
| [demo-script.md](03-development/demo-script.md) | 答辩演示脚本 |

## 正式说明书

| 文档 | 内容 |
| --- | --- |
| [02 设计说明书.docx](spec/02%20设计说明书.docx) | Word 版设计说明书 |
