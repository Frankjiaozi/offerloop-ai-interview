import { errorResponse, idParameter } from "../helpers";

export const interviewPaths = {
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
                items: { $ref: "#/components/schemas/InterviewSession" },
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
              schema: { $ref: "#/components/schemas/InterviewSession" },
            },
          },
        },
        "422": errorResponse("创建参数错误"),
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
              schema: { $ref: "#/components/schemas/InterviewSession" },
            },
          },
        },
        "404": errorResponse("会话不存在"),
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
            schema: { $ref: "#/components/schemas/SubmitAnswerRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "回答已保存",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SubmitAnswerResponse" },
            },
          },
        },
        "404": errorResponse("会话不存在"),
        "409": errorResponse("会话忙、面试暂停、超时或已结束"),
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
              schema: { $ref: "#/components/schemas/InterviewReport" },
            },
          },
        },
        "404": errorResponse("会话不存在"),
        "409": errorResponse("没有回答或会话正在处理"),
      },
    },
  },
  "/api/interviews/{id}/pause": {
    post: {
      summary: "暂停或继续面试并冻结有效作答时间",
      parameters: [idParameter],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/SetInterviewPausedRequest",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "更新后的面试会话",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InterviewSession" },
            },
          },
        },
        "404": errorResponse("会话不存在"),
        "409": errorResponse(
          "面试已结束（SESSION_FINISHED）或正在处理回答/报告（SESSION_BUSY）",
        ),
        "422": errorResponse("暂停参数错误"),
      },
    },
  },
};
