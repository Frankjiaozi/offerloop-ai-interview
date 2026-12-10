import {
  CreateInterviewRequestSchema,
  DashboardSchema,
  InterviewReportSchema,
  InterviewSessionSchema,
  KnowledgeSnippetSchema,
  ProviderSettingsSchema,
  ProviderTestResultSchema,
  RoleSchema,
  SaveSpeechSettingsResponseSchema,
  SaveProviderSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
  SpeechTranscriptionSchema,
  SubmitAnswerRequestSchema,
  SubmitAnswerResponseSchema,
  UpdateSpeechSettingsSchema,
  UpdateProviderSettingsSchema,
} from "@/contracts";
import { handleApi } from "@/server/http";
import { z } from "zod";

export const dynamic = "force-dynamic";

const KnowledgeSearchSchema = z.object({
  roleSlug: z.string().min(1),
  query: z.string().trim().min(1).max(1000),
  limit: z.number().int().min(1).max(8).default(3),
});

export function GET() {
  const schema = (value: z.ZodType, io: "input" | "output") =>
    z.toJSONSchema(value, {
      io,
      target: "draft-2020-12",
      unrepresentable: "any",
    });
  const idParameter = {
    name: "id",
    in: "path",
    required: true,
    schema: { type: "string" },
  } as const;
  const errorResponse = (description: string) => ({
    description,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ApiError" },
      },
    },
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
        KnowledgeSearchRequest: schema(KnowledgeSearchSchema, "input"),
        KnowledgeSnippet: schema(KnowledgeSnippetSchema, "output"),
        ProviderSettings: schema(ProviderSettingsSchema, "output"),
        UpdateProviderSettings: schema(UpdateProviderSettingsSchema, "input"),
        ProviderTestResult: schema(ProviderTestResultSchema, "output"),
        SaveProviderSettingsResponse: schema(
          SaveProviderSettingsResponseSchema,
          "output",
        ),
        SpeechSettings: schema(SpeechSettingsSchema, "output"),
        UpdateSpeechSettings: schema(UpdateSpeechSettingsSchema, "input"),
        SpeechTestResult: schema(SpeechTestResultSchema, "output"),
        SpeechTranscription: schema(
          SpeechTranscriptionSchema,
          "output",
        ),
        SaveSpeechSettingsResponse: schema(
          SaveSpeechSettingsResponseSchema,
          "output",
        ),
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
                  $ref: "#/components/schemas/KnowledgeSearchRequest",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "匹配的本地知识片段",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      $ref: "#/components/schemas/KnowledgeSnippet",
                    },
                  },
                },
              },
            },
            "404": errorResponse("岗位不存在"),
            "422": errorResponse("参数错误"),
          },
        },
      },
      "/api/interviews": {
        get: {
          summary: "获取最近面试会话",
          parameters: [
            {
              name: "limit",
              in: "query",
              required: false,
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 50,
                default: 10,
              },
            },
          ],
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
          parameters: [idParameter],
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
          parameters: [idParameter],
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
            "404": errorResponse("会话不存在"),
            "409": errorResponse("会话忙、超时或已结束"),
            "422": errorResponse("回答参数错误"),
          },
        },
      },
      "/api/interviews/{id}/finish": {
        post: {
          summary: "结束面试并生成五维能力报告",
          parameters: [idParameter],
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
            "404": errorResponse("会话不存在"),
            "409": errorResponse("没有回答或会话正在处理"),
          },
        },
      },
      "/api/interviews/{id}/report": {
        get: {
          summary: "读取已经生成的能力报告",
          parameters: [idParameter],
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
            "404": errorResponse("报告尚未生成"),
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
      "/api/settings": {
        get: {
          summary: "读取脱敏后的模型设置",
          responses: {
            "200": {
              description: "当前模型设置",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/ProviderSettings",
                  },
                },
              },
            },
          },
        },
        put: {
          summary: "保存模型设置到本机 .env.local",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateProviderSettings",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "设置已保存，需要重启服务",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SaveProviderSettingsResponse",
                  },
                },
              },
            },
            "422": errorResponse("设置参数错误"),
          },
        },
      },
      "/api/settings/test": {
        post: {
          summary: "使用当前表单临时测试模型连接，不保存密钥",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateProviderSettings",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "连接测试结果",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/ProviderTestResult",
                  },
                },
              },
            },
            "422": errorResponse("设置参数错误"),
          },
        },
      },
      "/api/speech/settings": {
        get: {
          summary: "读取脱敏后的阿里云语音设置",
          responses: {
            "200": {
              description: "当前语音设置",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SpeechSettings",
                  },
                },
              },
            },
            "403": errorResponse("仅允许本机访问"),
          },
        },
        put: {
          summary: "保存阿里云语音设置到本机 .env.local",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateSpeechSettings",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "语音设置已保存并立即生效",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SaveSpeechSettingsResponse",
                  },
                },
              },
            },
            "403": errorResponse("仅允许本机访问"),
            "422": errorResponse("设置参数错误"),
          },
        },
      },
      "/api/speech/settings/test": {
        post: {
          summary: "使用阿里云官方示例音频测试完整语音链路",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/UpdateSpeechSettings",
                },
              },
            },
          },
          responses: {
            "200": {
              description: "语音链路测试结果",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SpeechTestResult",
                  },
                },
              },
            },
            "403": errorResponse("仅允许本机访问"),
            "422": errorResponse("设置参数错误"),
          },
        },
      },
      "/api/speech/transcribe": {
        post: {
          summary: "上传 16 kHz 单声道 WAV 并返回阿里云一句话识别文本",
          requestBody: {
            required: true,
            content: {
              "audio/wav": {
                schema: { type: "string", format: "binary" },
              },
              "application/octet-stream": {
                schema: { type: "string", format: "binary" },
              },
            },
          },
          responses: {
            "200": {
              description: "语音转写结果",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/SpeechTranscription",
                  },
                },
              },
            },
            "415": errorResponse("音频格式错误"),
            "403": errorResponse("仅允许本机访问"),
            "413": errorResponse("音频文件过大"),
            "422": errorResponse("音频过短、过长或未识别到语音"),
            "429": errorResponse("阿里云限流"),
            "502": errorResponse("阿里云服务或鉴权异常"),
            "503": errorResponse("阿里云语音尚未配置"),
            "504": errorResponse("阿里云鉴权或识别超时"),
          },
        },
      },
    },
    "x-contract-source": "src/contracts/api.ts",
  }));
}
