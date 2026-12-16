import { errorResponse } from "../helpers";

export const speechPaths = {
  "/api/speech/realtime/sessions": {
    post: {
      summary: "创建与面试会话绑定的实时语音连接",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/RealtimeVoiceSessionRequest",
            },
          },
        },
      },
      responses: {
        "201": {
          description: "实时语音会话已创建",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/RealtimeVoiceSession",
              },
            },
          },
        },
        "403": errorResponse("仅允许本机访问"),
        "404": errorResponse("面试会话不存在"),
        "409": errorResponse("面试已结束或正在使用语音会话"),
        "422": errorResponse("会话参数错误"),
        "503": errorResponse("语音服务尚未配置"),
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
              schema: { $ref: "#/components/schemas/SpeechSettings" },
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
              schema: { $ref: "#/components/schemas/SpeechTestResult" },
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
      deprecated: true,
      summary: "已弃用：上传 WAV 并返回阿里云一句话识别文本",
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
              schema: { $ref: "#/components/schemas/SpeechTranscription" },
            },
          },
        },
        "403": errorResponse("仅允许本机访问"),
        "413": errorResponse("音频文件过大"),
        "415": errorResponse("音频格式错误"),
        "422": errorResponse("音频过短、过长或未识别到语音"),
        "429": errorResponse("阿里云限流"),
        "502": errorResponse("阿里云服务或鉴权异常"),
        "503": errorResponse("阿里云语音尚未配置"),
        "504": errorResponse("阿里云鉴权或识别超时"),
      },
    },
  },
};
