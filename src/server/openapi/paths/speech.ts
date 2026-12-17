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
        "404": errorResponse("SESSION_NOT_FOUND：面试会话不存在"),
        "409": errorResponse(
          "SESSION_FINISHED：面试已结束；VOICE_SESSION_ACTIVE：该面试已有活跃语音会话",
        ),
        "422": errorResponse("VOICE_SESSION_INVALID：会话参数错误"),
        "503": errorResponse("SPEECH_NOT_CONFIGURED：语音服务尚未配置"),
      },
    },
  },
  "/api/speech/realtime/sessions/{sessionId}/offer": {
    parameters: [
      {
        name: "sessionId",
        in: "path",
        required: true,
        description: "创建实时语音会话时返回的 sessionId",
        schema: { type: "string", format: "uuid" },
      },
    ],
    post: {
      summary: "为有效语音会话代投 SmallWebRTC offer",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/RealtimeVoiceOfferRequest",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "网关 SDP answer；不包含网关地址或任何密钥",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/RealtimeVoiceOfferResponse",
              },
            },
          },
        },
        "403": errorResponse("SPEECH_LOCAL_ONLY：仅允许本机访问"),
        "404": errorResponse("VOICE_SESSION_NOT_FOUND：实时语音会话不存在"),
        "409": errorResponse("SESSION_FINISHED：绑定面试已不在进行中"),
        "410": errorResponse("VOICE_SESSION_EXPIRED：会话已超过 expiresAt"),
        "422": errorResponse("VOICE_OFFER_INVALID：SDP offer 结构错误"),
        "502": errorResponse("VOICE_GATEWAY_UNAVAILABLE：语音网关暂不可用"),
      },
    },
    patch: {
      summary: "为有效语音会话代投 ICE candidate",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/RealtimeVoiceIcePatchRequest",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "ICE candidate 已转发",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/RealtimeVoiceIcePatchResponse",
              },
            },
          },
        },
        "403": errorResponse("SPEECH_LOCAL_ONLY：仅允许本机访问"),
        "404": errorResponse("VOICE_SESSION_NOT_FOUND：实时语音会话不存在"),
        "409": errorResponse("SESSION_FINISHED：绑定面试已不在进行中"),
        "410": errorResponse("VOICE_SESSION_EXPIRED：会话已超过 expiresAt"),
        "422": errorResponse("VOICE_ICE_INVALID：ICE candidate 结构错误"),
        "502": errorResponse("VOICE_GATEWAY_UNAVAILABLE：语音网关暂不可用"),
      },
    },
  },
  "/api/speech/realtime/sessions/{sessionId}": {
    parameters: [
      {
        name: "sessionId",
        in: "path",
        required: true,
        description: "要释放的实时语音会话 ID",
        schema: { type: "string", format: "uuid" },
      },
    ],
    delete: {
      summary: "显式释放实时语音会话并取消当前播报",
      responses: {
        "204": {
          description: "会话已释放；会话已过期或不存在时同样幂等返回",
        },
        "403": errorResponse("SPEECH_LOCAL_ONLY：仅允许本机访问"),
        "422": errorResponse("VOICE_SESSION_INVALID：sessionId 不是 UUID"),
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
