import { describe, expect, it } from "vitest";
import {
  CreateInterviewRequestSchema,
  InterviewSessionSchema,
  SetInterviewPausedRequestSchema,
  SubmitAnswerRequestSchema,
} from "@/contracts/interview";
import { DashboardSchema } from "@/contracts/dashboard";
import { InterviewReportSchema } from "@/contracts/report";
import {
  DEEPSEEK_PROVIDER_DEFAULTS,
  LlmProviderSettingSchema,
  OPENAI_COMPATIBLE_PROVIDER_DEFAULTS,
  UpdateProviderSettingsSchema,
} from "@/contracts/settings";
import {
  RealtimeVoiceIcePatchRequestSchema,
  RealtimeVoiceGatewayOfferRequestSchema,
  RealtimeVoiceOfferRequestSchema,
  RealtimeVoiceOfferResponseSchema,
  RealtimeVoicePauseMessageSchema,
  RealtimeVoicePlaybackEventSchema,
  RealtimeVoiceInputModeSchema,
  RealtimeVoiceSessionRequestSchema,
  RealtimeVoiceSessionSchema,
  RealtimeVoiceSpeakMessageSchema,
  RealtimeVoiceUserTurnMessageSchema,
  SpeechSettingsSchema,
  SpeechTranscriptionSchema,
  UpdateSpeechSettingsSchema,
  VoiceGatewayRuntimeConfigSchema,
} from "@/contracts/speech";

describe("API 契约", () => {
  it("模型提供方新增 DeepSeek 官方默认并保留既有 provider", () => {
    expect(LlmProviderSettingSchema.options).toEqual([
      "mock",
      "openai-compatible",
      "deepseek",
    ]);
    expect(OPENAI_COMPATIBLE_PROVIDER_DEFAULTS).toEqual({
      wireApi: "responses",
      baseUrl: "http://127.0.0.1:57321/v1",
      model: "deepseek-v4.1-flash",
    });
    expect(DEEPSEEK_PROVIDER_DEFAULTS).toEqual({
      wireApi: "responses",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
    });
    const deepseek = {
      provider: "deepseek" as const,
      wireApi: DEEPSEEK_PROVIDER_DEFAULTS.wireApi,
      baseUrl: DEEPSEEK_PROVIDER_DEFAULTS.baseUrl,
      model: DEEPSEEK_PROVIDER_DEFAULTS.model,
      maxTokens: 100_000,
      timeoutMs: 30000,
      speechLanguage: "zh-CN",
      clearApiKey: false,
    };
    expect(UpdateProviderSettingsSchema.parse(deepseek)).toMatchObject({
      provider: "deepseek",
      maxTokens: 100_000,
    });
    expect(() =>
      UpdateProviderSettingsSchema.parse({
        ...deepseek,
        maxTokens: 384_001,
      }),
    ).toThrow();
  });

  it("语音网关运行配置默认使用 cosyvoice 并补齐安全默认值", () => {
    expect(
      VoiceGatewayRuntimeConfigSchema.parse({
        ALIYUN_NLS_APP_KEY: "test-app-key",
        ALIYUN_NLS_TOKEN: "short-lived-token",
        DASHSCOPE_API_KEY: "sk-test-value",
      }),
    ).toMatchObject({
      VOICE_GATEWAY_URL: "http://127.0.0.1:7860",
      VOICE_STT_PROVIDER: "aliyun",
      VOICE_TTS_PROVIDER: "cosyvoice",
      ALIYUN_NLS_REGION_ID: "cn-shanghai",
      COSYVOICE_REGION: "cn-beijing",
      COSYVOICE_MODEL: "cosyvoice-v3-flash",
      COSYVOICE_VOICE: "longanhuan_v3",
    });
  });

  it.each([
    ["aliyun", "需要短期 Token 或完整的 AccessKey ID/Secret"],
    ["cosyvoice", "CosyVoice 需要 DASHSCOPE_API_KEY"],
  ])("默认 cosyvoice 配置缺少 %s 所需凭证时失败", (_provider, message) => {
    expect(() => VoiceGatewayRuntimeConfigSchema.parse({})).toThrow(message);
  });

  it("空 DASHSCOPE_API_KEY 在 NLS TTS 回退下按未设置处理", () => {
    const parsed = VoiceGatewayRuntimeConfigSchema.parse({
      VOICE_TTS_PROVIDER: "aliyun",
      ALIYUN_NLS_APP_KEY: "test-app-key",
      ALIYUN_NLS_TOKEN: "short-lived-token",
      DASHSCOPE_API_KEY: "",
    });
    expect(parsed.DASHSCOPE_API_KEY).toBeUndefined();
  });

  it("保留显式 NLS TTS 回退并要求完整阿里云凭证", () => {
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_TTS_PROVIDER: "aliyun",
        ALIYUN_NLS_APP_KEY: "",
        ALIYUN_NLS_TOKEN: "   ",
      }),
    ).toThrow("ALIYUN_NLS_APP_KEY");
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_TTS_PROVIDER: "aliyun",
      }),
    ).toThrow("ALIYUN_NLS_APP_KEY");
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_TTS_PROVIDER: "aliyun",
        ALIYUN_NLS_APP_KEY: "test-app-key",
      }),
    ).toThrow("需要短期 Token 或完整的 AccessKey ID/Secret");
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_TTS_PROVIDER: "aliyun",
        ALIYUN_NLS_APP_KEY: "test-app-key",
        ALIYUN_NLS_TOKEN: "short-lived-token",
      }),
    ).not.toThrow();
  });

  it("拒绝已移除的本地 provider", () => {
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_STT_PROVIDER: "sensevoice",
      }),
    ).toThrow();
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        VOICE_TTS_PROVIDER: "kokoro",
      }),
    ).toThrow();
  });

  it("拒绝带凭证或非 HTTP(S) 的网关地址", () => {
    const credentials = {
      ALIYUN_NLS_APP_KEY: "test-app-key",
      ALIYUN_NLS_TOKEN: "short-lived-token",
      DASHSCOPE_API_KEY: "sk-test-value",
    };
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        ...credentials,
        VOICE_GATEWAY_URL: "http://user:password@localhost:7860",
      }),
    ).toThrow("不含凭证");
    expect(() =>
      VoiceGatewayRuntimeConfigSchema.parse({
        ...credentials,
        VOICE_GATEWAY_URL: "ftp://localhost:7860",
      }),
    ).toThrow("不含凭证");
  });

  it("为创建面试请求补齐安全默认值", () => {
    const parsed = CreateInterviewRequestSchema.parse({
      roleSlug: "java-backend",
    });

    expect(parsed).toMatchObject({
      difficulty: "mid",
      mode: "practice",
      questionCount: 5,
      durationMinutes: 30,
      focusAreas: [],
      materials: [],
    });
  });

  it("暂停契约允许旧服务省略计时字段，并保留兼容的新字段校验", () => {
    expect(SetInterviewPausedRequestSchema.parse({ paused: true })).toEqual({
      paused: true,
    });
    expect(() => SetInterviewPausedRequestSchema.parse({})).toThrow();

    const pausedAt = InterviewSessionSchema.shape.pausedAt;
    const pausedDurationMs = InterviewSessionSchema.shape.pausedDurationMs;
    expect(pausedAt.parse(undefined)).toBeUndefined();
    expect(pausedAt.parse(null)).toBeNull();
    expect(pausedAt.parse("2026-12-21T10:00:00.000Z")).toBe(
      "2026-12-21T10:00:00.000Z",
    );
    expect(pausedDurationMs.parse(undefined)).toBeUndefined();
    expect(pausedDurationMs.parse(0)).toBe(0);
    expect(() => pausedDurationMs.parse(-1)).toThrow();

    const completed = { pausedAt: "2026-12-21T10:00:00.000Z" };
    expect(() =>
      InterviewSessionSchema.parse({
        id: "session-1",
        roleId: "role-java-backend",
        roleName: "Java 后端工程师",
        roleSlug: "java-backend",
        title: "Java 后端专项练习",
        mode: "practice",
        status: "completed",
        difficulty: "mid",
        interviewerTone: "neutral",
        questionCount: 3,
        currentQuestionIndex: 3,
        durationMinutes: 20,
        elapsedSeconds: 60,
        overallScore: 80,
        startedAt: "2026-12-21T10:00:00.000Z",
        completedAt: "2026-12-21T10:01:00.000Z",
        pausedDurationMs: 0,
        currentQuestion: null,
        deadlineAt: "2026-12-21T10:20:00.000Z",
        ...completed,
      }),
    ).toThrow("已结束或已放弃的面试不得保留暂停起点");
  });

  it("Dashboard 维度趋势保持可选，并约束最多八场、五个唯一且完整的维度", () => {
    const schema = DashboardSchema.shape.dimensionTrend;
    expect(schema.parse(undefined)).toBeUndefined();
    const dimensions = [
      { key: "technical" as const, score: 80 },
      { key: "depth" as const, score: 81 },
      { key: "logic" as const, score: 82 },
      { key: "communication" as const, score: 83 },
      { key: "roleFit" as const, score: 84 },
    ];
    const trend = {
      sessionId: "session-1",
      completedAt: "2026-12-21T10:00:00.000Z",
      dimensions,
    };
    expect(
      schema.parse([trend]),
    ).toHaveLength(1);
    expect(() =>
      schema.parse([
        {
          sessionId: "session-1",
          completedAt: "2026-12-21T10:00:00.000Z",
          dimensions: [
            ...dimensions.slice(0, 4),
            { key: "technical" as const, score: 80 },
          ],
        },
      ]),
    ).toThrow("维度趋势不能包含重复维度");
    expect(() =>
      schema.parse([
        {
          sessionId: "session-1",
          completedAt: "2026-12-21T10:00:00.000Z",
          dimensions: dimensions.slice(0, 4),
        },
      ]),
    ).toThrow();
    expect(() =>
      schema.parse(
        Array.from({ length: 9 }, (_, index) => ({
          ...trend,
          sessionId: `session-${index}`,
        })),
      ),
    ).toThrow();
  });

  it("创建面试请求不传 materials 时默认空数组", () => {
    const parsed = CreateInterviewRequestSchema.parse({
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
    });

    expect(parsed.materials).toEqual([]);
  });

  it("创建面试请求接受 1～3 条合法候选人材料", () => {
    const validMaterials = [
      {
        kind: "resume" as const,
        title: "我的简历",
        content: "负责订单模块与缓存优化。",
      },
      {
        kind: "jd" as const,
        title: "目标岗位 JD",
        content: "要求熟悉 Java 并发与分布式系统。",
      },
      {
        kind: "project" as const,
        title: "电商秒杀项目",
        content: "基于消息队列削峰，QPS 提升 3 倍。",
      },
    ];

    const parsed = CreateInterviewRequestSchema.parse({
      roleSlug: "java-backend",
      materials: validMaterials,
    });

    expect(parsed.materials).toHaveLength(3);
    expect(parsed.materials[0].kind).toBe("resume");
  });

  it("创建面试请求拒绝材料条数超限、title 超长或 content 越界", () => {
    const validMaterial = {
      kind: "resume" as const,
      title: "我的简历",
      content: "负责订单模块与缓存优化。",
    };

    // 超过 3 条
    expect(() =>
      CreateInterviewRequestSchema.parse({
        roleSlug: "java-backend",
        materials: [validMaterial, validMaterial, validMaterial, validMaterial],
      }),
    ).toThrow();

    // title 超过 60 字符
    expect(() =>
      CreateInterviewRequestSchema.parse({
        roleSlug: "java-backend",
        materials: [{ ...validMaterial, title: "很".repeat(61) }],
      }),
    ).toThrow();

    // content 为空（trim 后不足 1 字符）
    expect(() =>
      CreateInterviewRequestSchema.parse({
        roleSlug: "java-backend",
        materials: [{ ...validMaterial, content: "   " }],
      }),
    ).toThrow();

    // content 超过 20000 字符
    expect(() =>
      CreateInterviewRequestSchema.parse({
        roleSlug: "java-backend",
        materials: [{ ...validMaterial, content: "很".repeat(20001) }],
      }),
    ).toThrow();
  });

  it("拒绝过短或空白回答", () => {
    expect(() =>
      SubmitAnswerRequestSchema.parse({
        content: "  ",
        clientMessageId: "b7c83f87-6a40-4501-9903-22093a36e60d",
      }),
    ).toThrow();
  });

  it("约束报告分数在 0 到 100 之间", () => {
    const report = {
      id: "report-1",
      sessionId: "session-1",
      roleName: "Java 后端工程师",
      overallScore: 87,
      level: "表现良好" as const,
      summary: "回答结构清楚。",
      dimensions: [
        {
          key: "technical" as const,
          label: "技术正确性",
          score: 84,
          feedback: "核心概念准确。",
        },
        {
          key: "depth" as const,
          label: "知识深度",
          score: 80,
          feedback: "能够解释关键原理。",
        },
        {
          key: "logic" as const,
          label: "逻辑严谨性",
          score: 85,
          feedback: "层次清楚。",
        },
        {
          key: "communication" as const,
          label: "表达沟通",
          score: 86,
          feedback: "表达自然。",
        },
        {
          key: "roleFit" as const,
          label: "岗位匹配度",
          score: 83,
          feedback: "关注了真实工程场景。",
        },
      ],
      strengths: ["能够先给结论"],
      improvements: ["补充边界条件"],
      actionPlan: ["复习索引失效场景"],
      questionReviews: [],
      generatedAt: new Date().toISOString(),
      provider: "mock" as const,
      completion: {
        reason: "all_questions" as const,
        answeredQuestions: 5,
        totalQuestions: 5,
      },
    };

    expect(InterviewReportSchema.parse(report).overallScore).toBe(87);
    expect(() =>
      InterviewReportSchema.parse({ ...report, overallScore: 120 }),
    ).toThrow();
    expect(() =>
      InterviewReportSchema.parse({
        ...report,
        dimensions: report.dimensions.slice(0, 4),
      }),
    ).toThrow();
  });

  it("约束阿里云语音设置与转写结果", () => {
    expect(
      UpdateSpeechSettingsSchema.parse({
        regionId: "cn-beijing",
        appKey: "app-key",
      }),
    ).toMatchObject({
      regionId: "cn-beijing",
      appKey: "app-key",
      clearCredentials: false,
    });
    expect(() =>
      UpdateSpeechSettingsSchema.parse({
        regionId: "us-east-1",
      }),
    ).toThrow();
    expect(
      SpeechSettingsSchema.parse({
        provider: "aliyun",
        regionId: "cn-shanghai",
        appKeyHint: "",
        hasAppKey: false,
        hasAccessKeyId: false,
        hasAccessKeySecret: false,
        configured: false,
      }),
    ).toMatchObject({
      provider: "aliyun",
      configured: false,
    });
    expect(
      SpeechTranscriptionSchema.parse({
        text: "这是一次语音回答。",
        provider: "aliyun",
        durationMs: 1200,
        taskId: "task-1",
      }),
    ).toMatchObject({ provider: "aliyun", durationMs: 1200 });
    expect(() =>
      SpeechTranscriptionSchema.parse({
        text: "",
        provider: "aliyun",
        durationMs: 1200,
        taskId: null,
      }),
    ).toThrow();
  });

  it("实时语音会话绑定面试并限制为同源 offer 地址", () => {
    const interviewId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";
    expect(
      RealtimeVoiceSessionRequestSchema.parse({ interviewId }),
    ).toEqual({ interviewId, inputMode: "auto" });
    expect(
      RealtimeVoiceSessionRequestSchema.parse({
        interviewId,
        inputMode: "manual",
      }),
    ).toEqual({ interviewId, inputMode: "manual" });
    expect(() =>
      RealtimeVoiceSessionRequestSchema.parse({
        interviewId,
        inputMode: "push-to-talk",
      }),
    ).toThrow();

    const session = RealtimeVoiceSessionSchema.parse({
      sessionId: "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
      interviewId,
      transport: "small-webrtc",
      offerUrl:
        "/api/speech/realtime/sessions/8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2/offer",
      expiresAt: "2026-12-16T12:00:00.000Z",
    });
    expect(session.transport).toBe("small-webrtc");
    expect(session.inputMode).toBe("auto");
    expect(
      RealtimeVoiceSessionSchema.parse({
        ...session,
        inputMode: "manual",
      }).inputMode,
    ).toBe("manual");
    expect(() =>
      RealtimeVoiceSessionSchema.parse({
        ...session,
        inputMode: "unknown",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoiceSessionSchema.parse({
        ...session,
        offerUrl: "https://external.example/api/offer",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoiceSessionSchema.parse({
        ...session,
        offerUrl:
          "/api/speech/realtime/sessions/2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06/offer",
      }),
    ).toThrow("offerUrl 必须与 sessionId 对应");
    expect(() =>
      RealtimeVoiceSessionSchema.parse({
        ...session,
        offerUrl: "/api/speech/realtime/sessions/../offer",
      }),
    ).toThrow();
  });

  it("实时语音输入模式只允许冻结的 auto 与 manual", () => {
    expect(RealtimeVoiceInputModeSchema.options).toEqual([
      "auto",
      "manual",
    ]);
  });

  it("内部 offer 载荷透传会话输入模式，并为旧服务默认 auto", () => {
    const sessionId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    const offer = {
      sdp: "v=0",
      type: "offer" as const,
      request_data: {
        offerloopSessionId: sessionId,
      },
    };

    expect(
      RealtimeVoiceGatewayOfferRequestSchema.parse(offer).request_data,
    ).toEqual({
      offerloopSessionId: sessionId,
      inputMode: "auto",
    });
    expect(
      RealtimeVoiceGatewayOfferRequestSchema.parse({
        ...offer,
        request_data: {
          offerloopSessionId: sessionId,
          inputMode: "manual",
        },
      }).request_data,
    ).toEqual({
      offerloopSessionId: sessionId,
      inputMode: "manual",
    });
  });

  it("实时语音回合把 UUID turnId 直接用作回答幂等键", () => {
    const turnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    expect(
      RealtimeVoiceUserTurnMessageSchema.parse({
        type: "offerloop.user-turn",
        turnId,
        text: "我会先用唯一键保证幂等。",
        timestamp: "2026-12-16T11:00:00.000+00:00",
      }),
    ).toMatchObject({ turnId });
    expect(() =>
      RealtimeVoiceUserTurnMessageSchema.parse({
        type: "offerloop.user-turn",
        turnId: "voice-1",
        text: "测试",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoiceUserTurnMessageSchema.parse({
        type: "offerloop.user-turn",
        turnId,
        text: "啊",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoiceUserTurnMessageSchema.parse({
        type: "offerloop.user-turn",
        turnId: "5d9f3472-15f1-489f-a2a6-83bb9f243fa8",
        text: "测试",
        timestamp: "not-an-iso-time",
      }),
    ).toThrow();
  });

  it("实时播报命令关联用户回合并支持首题无来源回合", () => {
    const turnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    expect(
      RealtimeVoiceSpeakMessageSchema.parse({
        type: "offerloop.speak",
        data: {
          utteranceId: "message-1",
          replyToTurnId: turnId,
          text: "下一题，请解释缓存击穿。",
        },
      }),
    ).toMatchObject({
      type: "offerloop.speak",
      data: { replyToTurnId: turnId },
    });
    expect(
      RealtimeVoiceSpeakMessageSchema.parse({
        type: "offerloop.speak",
        data: {
          utteranceId: "message-2",
          text: "这是开场问题。",
        },
      }),
    ).toMatchObject({ data: { text: "这是开场问题。" } });
    expect(() =>
      RealtimeVoiceSpeakMessageSchema.parse({
        type: "offerloop.speak",
        data: {
          utteranceId: "",
          text: "   ",
        },
      }),
    ).toThrow();
  });

  it("实时语音暂停消息只接受回合暂停和整场暂停两种判别联合", () => {
    expect(
      RealtimeVoicePauseMessageSchema.parse({
        type: "offerloop.pause-turn",
        data: { paused: true },
      }),
    ).toEqual({
      type: "offerloop.pause-turn",
      data: { paused: true },
    });
    expect(
      RealtimeVoicePauseMessageSchema.parse({
        type: "offerloop.pause-interview",
        data: { paused: false },
      }),
    ).toEqual({
      type: "offerloop.pause-interview",
      data: { paused: false },
    });
    expect(() =>
      RealtimeVoicePauseMessageSchema.parse({
        type: "offerloop.pause-turn",
        data: { paused: "yes" },
      }),
    ).toThrow();
  });

  it("播报状态事件为旧音频丢弃提供可关联、可断言的终态", () => {
    const utteranceId = "message-1";
    const replyToTurnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";

    expect(
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        replyToTurnId,
        state: "started",
      }),
    ).toMatchObject({ state: "started" });
    expect(
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        replyToTurnId,
        state: "completed",
      }),
    ).toMatchObject({ state: "completed" });
    expect(
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        replyToTurnId,
        state: "interrupted",
        reason: "user-speech",
        timestamp: "2026-12-16T11:00:00.000+00:00",
      }),
    ).toMatchObject({ state: "interrupted", reason: "user-speech" });
    expect(
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        replyToTurnId,
        state: "discarded",
        reason: "stale-turn",
      }),
    ).toMatchObject({ state: "discarded", reason: "stale-turn" });
    expect(
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "interrupted",
        reason: "connection-lost",
      }),
    ).toMatchObject({ state: "interrupted", reason: "connection-lost" });
    expect(() =>
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "interrupted",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "started",
        reason: "user-speech",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "completed",
        reason: "user-speech",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "interrupted",
        reason: "stale-turn",
      }),
    ).toThrow();
    expect(() =>
      RealtimeVoicePlaybackEventSchema.parse({
        type: "offerloop.playback",
        utteranceId,
        state: "discarded",
        reason: "new-turn",
      }),
    ).toThrow();
  });

  it("SmallWebRTC offer、answer 与 ICE 补偿载荷可验证", () => {
    expect(
      RealtimeVoiceOfferRequestSchema.parse({
        sdp: "v=0\r\n",
        type: "offer",
        pc_id: null,
        restart_pc: false,
      }),
    ).toMatchObject({ type: "offer", pc_id: null });
    expect(
      RealtimeVoiceOfferResponseSchema.parse({
        sdp: "v=0\r\n",
        type: "answer",
        pc_id: "pc-1",
      }),
    ).toMatchObject({ type: "answer", pc_id: "pc-1" });
    expect(
      RealtimeVoiceIcePatchRequestSchema.parse({
        pc_id: "pc-1",
        candidates: [
          {
            candidate: "candidate:1 1 udp 1 127.0.0.1 9000 typ host",
            sdp_mid: "0",
            sdp_mline_index: 0,
          },
        ],
      }),
    ).toMatchObject({ pc_id: "pc-1" });
    expect(() =>
      RealtimeVoiceOfferRequestSchema.parse({
        sdp: "",
        type: "answer",
      }),
    ).toThrow();
  });
});
