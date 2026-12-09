import {
  CreateInterviewRequestSchema,
  DashboardSchema,
  InterviewReportSchema,
  InterviewSessionSchema,
  RoleSchema,
  SubmitAnswerRequestSchema,
  SubmitAnswerResponseSchema,
} from "@/contracts";
import { handleApi } from "@/server/http";
import { z } from "zod";

export const dynamic = "force-dynamic";

export function GET() {
  const schema = (value: z.ZodType, io: "input" | "output") =>
    z.toJSONSchema(value, {
      io,
      target: "draft-2020-12",
      unrepresentable: "any",
    });
  return handleApi(() => ({
    openapi: "3.1.0",
    info: {
      title: "OfferLoop API",
      version: "0.1.0",
      description: "AI 模拟面试平台的同源 REST 接口。",
    },
    servers: [{ url: "/" }],
    components: {
      schemas: {
        Role: schema(RoleSchema, "output"),
        InterviewSession: schema(InterviewSessionSchema, "output"),
        CreateInterviewRequest: schema(CreateInterviewRequestSchema, "input"),
        SubmitAnswerRequest: schema(SubmitAnswerRequestSchema, "input"),
        SubmitAnswerResponse: schema(SubmitAnswerResponseSchema, "output"),
        InterviewReport: schema(InterviewReportSchema, "output"),
        Dashboard: schema(DashboardSchema, "output"),
        ApiError: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                details: {},
              },
            },
          },
        },
      },
    },
    paths: {
      "/api/health": {
        get: {
          summary: "健康检查、种子数据状态与模型提供方",
          responses: { "200": { description: "服务可用" } },
        },
      },
      "/api/roles": {
        get: {
          summary: "岗位列表",
          responses: {
            "200": {
              description: "岗位列表",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Role" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/knowledge/search": {
        post: {
          summary: "在指定岗位知识库中检索 RAG 上下文",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["roleSlug", "query"],
                  properties: {
                    roleSlug: { type: "string" },
                    query: { type: "string" },
                    limit: { type: "integer", minimum: 1, maximum: 8 },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "匹配的本地知识片段" },
            "422": {
              description: "参数错误",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ApiError" },
                },
              },
            },
          },
        },
      },
      "/api/interviews": {
        get: {
          summary: "获取最近面试会话",
          responses: {
            "200": {
              description: "最近会话",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      $ref: "#/components/schemas/InterviewSession",
                    },
                  },
                },
              },
            },
          },
        },
        post: {
          summary: "创建岗位化面试会话",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/CreateInterviewRequest",
                },
              },
            },
          },
          responses: {
            "201": {
              description: "会话已创建",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/InterviewSession",
                  },
                },
              },
            },
          },
        },
      },
      "/api/interviews/{id}": {
        get: {
          summary: "获取会话、当前问题与完整消息流",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "会话详情",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/InterviewSession",
                  },
                },
              },
            },
            "404": { description: "会话不存在" },
          },
        },
      },
      "/api/interviews/{id}/answers": {
        post: {
          summary: "提交文字或语音转写回答并获取追问/下一题",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SubmitAnswerRequest",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "回答已保存",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SubmitAnswerResponse",
                  },
                },
              },
            },
            "409": { description: "会话忙或已结束" },
          },
        },
      },
      "/api/interviews/{id}/finish": {
        post: {
          summary: "结束面试并生成五维能力报告",
          responses: {
            "200": {
              description: "能力报告",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/InterviewReport",
                  },
                },
              },
            },
          },
        },
      },
      "/api/interviews/{id}/report": {
        get: {
          summary: "读取已经生成的能力报告",
          responses: {
            "200": { description: "能力报告" },
            "404": { description: "报告尚未生成" },
          },
        },
      },
      "/api/dashboard": {
        get: {
          summary: "成长面板聚合数据",
          responses: {
            "200": {
              description: "成长面板",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Dashboard" },
                },
              },
            },
          },
        },
      },
    },
    "x-contract-source": "src/contracts/api.ts",
  }));
}
