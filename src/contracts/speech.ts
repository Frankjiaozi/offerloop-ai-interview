import { z } from "zod";
import { IsoDateTimeSchema } from "./common";

export const AliyunNlsRegionSchema = z.enum([
  "cn-shanghai",
  "cn-beijing",
  "cn-shenzhen",
]);
export type AliyunNlsRegion = z.infer<typeof AliyunNlsRegionSchema>;

export const SpeechSttProviderSchema = z.literal("aliyun");
export type SpeechSttProvider = z.infer<typeof SpeechSttProviderSchema>;

export const SpeechTtsProviderSchema = z.enum(["aliyun", "cosyvoice"]);
export type SpeechTtsProvider = z.infer<typeof SpeechTtsProviderSchema>;

const CosyVoiceRegionSchema = z.enum([
  "cn-beijing",
  "ap-southeast-1",
  "cn-hongkong",
  "us-east-1",
  "eu-central-1",
  "ap-northeast-1",
]);

const OptionalRuntimeValueSchema = <T extends z.ZodType>(
  schema: T,
) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema.optional(),
  );

export const VoiceGatewayRuntimeConfigSchema = z
  .object({
    VOICE_GATEWAY_URL: z
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          ["http:", "https:"].includes(url.protocol) &&
          !url.username &&
          !url.password
        );
      }, "VOICE_GATEWAY_URL 必须是不含凭证的 HTTP(S) 地址")
      .default("http://127.0.0.1:7860"),
    VOICE_STT_PROVIDER: SpeechSttProviderSchema.default("aliyun"),
    VOICE_TTS_PROVIDER: SpeechTtsProviderSchema.default("cosyvoice"),
    ALIYUN_NLS_REGION_ID: AliyunNlsRegionSchema.default("cn-shanghai"),
    ALIYUN_NLS_APP_KEY: OptionalRuntimeValueSchema(
      z.string().trim().min(1).max(128),
    ),
    ALIYUN_NLS_TOKEN: OptionalRuntimeValueSchema(
      z.string().trim().min(1).max(2048),
    ),
    ALIYUN_ACCESS_KEY_ID: OptionalRuntimeValueSchema(
      z.string().trim().min(8).max(128),
    ),
    ALIYUN_ACCESS_KEY_SECRET: OptionalRuntimeValueSchema(
      z.string().trim().min(8).max(256),
    ),
    DASHSCOPE_API_KEY: OptionalRuntimeValueSchema(
      z.string().trim().min(8).max(256),
    ),
    COSYVOICE_REGION: CosyVoiceRegionSchema.default("cn-beijing"),
    COSYVOICE_WORKSPACE: OptionalRuntimeValueSchema(
      z.string().trim().min(1).max(256),
    ),
    COSYVOICE_MODEL: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .default("cosyvoice-v3-flash"),
    COSYVOICE_VOICE: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .default("longanhuan_v3"),
  })
  .superRefine((config, context) => {
    const needsAliyun =
      config.VOICE_STT_PROVIDER === "aliyun" ||
      config.VOICE_TTS_PROVIDER === "aliyun";
    if (needsAliyun && !config.ALIYUN_NLS_APP_KEY) {
      context.addIssue({
        code: "custom",
        path: ["ALIYUN_NLS_APP_KEY"],
        message: "阿里云实时语音需要 ALIYUN_NLS_APP_KEY",
      });
    }
    if (
      needsAliyun &&
      !config.ALIYUN_NLS_TOKEN &&
      (!config.ALIYUN_ACCESS_KEY_ID ||
        !config.ALIYUN_ACCESS_KEY_SECRET)
    ) {
      context.addIssue({
        code: "custom",
        path: ["ALIYUN_NLS_TOKEN"],
        message: "需要短期 Token 或完整的 AccessKey ID/Secret",
      });
    }
    if (
      config.VOICE_TTS_PROVIDER === "cosyvoice" &&
      !config.DASHSCOPE_API_KEY
    ) {
      context.addIssue({
        code: "custom",
        path: ["DASHSCOPE_API_KEY"],
        message: "CosyVoice 需要 DASHSCOPE_API_KEY",
      });
    }
  });
export type VoiceGatewayRuntimeConfig = z.infer<
  typeof VoiceGatewayRuntimeConfigSchema
>;

export const SpeechSettingsSchema = z.object({
  provider: z.literal("aliyun"),
  regionId: AliyunNlsRegionSchema,
  appKeyHint: z.string(),
  hasAppKey: z.boolean(),
  hasAccessKeyId: z.boolean(),
  hasAccessKeySecret: z.boolean(),
  configured: z.boolean(),
});
export type SpeechSettings = z.infer<typeof SpeechSettingsSchema>;

export const UpdateSpeechSettingsSchema = z.object({
  regionId: AliyunNlsRegionSchema.default("cn-shanghai"),
  appKey: z.string().trim().min(1).max(128).optional(),
  accessKeyId: z.string().trim().min(8).max(128).optional(),
  accessKeySecret: z.string().trim().min(8).max(256).optional(),
  clearCredentials: z.boolean().default(false),
});
export type UpdateSpeechSettings = z.input<
  typeof UpdateSpeechSettingsSchema
>;

export const SaveSpeechSettingsResponseSchema = z.object({
  settings: SpeechSettingsSchema,
  restartRequired: z.boolean(),
  message: z.string(),
});
export type SaveSpeechSettingsResponse = z.infer<
  typeof SaveSpeechSettingsResponseSchema
>;

export const SpeechTestResultSchema = z.object({
  ok: z.boolean(),
  provider: z.literal("aliyun"),
  latencyMs: z.number().int().min(0),
  message: z.string(),
});
export type SpeechTestResult = z.infer<typeof SpeechTestResultSchema>;

export const SpeechTranscriptionSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  provider: z.literal("aliyun"),
  durationMs: z.number().int().min(0).max(60_000),
  taskId: z.string().nullable(),
});
export type SpeechTranscription = z.infer<
  typeof SpeechTranscriptionSchema
>;

export const RealtimeVoiceInputModeSchema = z.enum(["auto", "manual"]);
export type RealtimeVoiceInputMode = z.infer<
  typeof RealtimeVoiceInputModeSchema
>;

export const RealtimeVoiceSessionRequestSchema = z.object({
  interviewId: z.uuid(),
  /**
   * `auto` 保留现有停说自动提交；`manual` 由页面控制录音并在“回答完毕”时
   * 直接提交可编辑草稿。省略时为 `auto`，保证旧客户端保持兼容。
   */
  inputMode: RealtimeVoiceInputModeSchema.default("auto"),
});
export type RealtimeVoiceSessionRequest = z.input<
  typeof RealtimeVoiceSessionRequestSchema
>;

export const RealtimeVoiceSessionSchema = z.object({
  sessionId: z.uuid(),
  interviewId: z.uuid(),
  transport: z.literal("small-webrtc"),
  /** 旧服务可省略该字段，前端按现有自动模式解释。 */
  inputMode: RealtimeVoiceInputModeSchema.default("auto"),
  offerUrl: z
    .string()
    .trim()
    .regex(
      /^\/api\/speech\/realtime\/sessions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/offer$/i,
    ),
  expiresAt: IsoDateTimeSchema,
}).superRefine((session, context) => {
  const expectedOfferUrl = `/api/speech/realtime/sessions/${session.sessionId}/offer`;
  if (session.offerUrl !== expectedOfferUrl) {
    context.addIssue({
      code: "custom",
      path: ["offerUrl"],
      message: "offerUrl 必须与 sessionId 对应",
    });
  }
});
export type RealtimeVoiceSession = z.infer<
  typeof RealtimeVoiceSessionSchema
>;

export const RealtimeVoiceUserTurnMessageSchema = z.object({
  type: z.literal("offerloop.user-turn"),
  turnId: z.uuid(),
  text: z.string().trim().min(2).max(5000),
  timestamp: IsoDateTimeSchema.optional(),
});
export type RealtimeVoiceUserTurnMessage = z.infer<
  typeof RealtimeVoiceUserTurnMessageSchema
>;

export const RealtimeVoiceSpeakMessageSchema = z.object({
  type: z.literal("offerloop.speak"),
  data: z.object({
    utteranceId: z.string().trim().min(1).max(128),
    replyToTurnId: z.uuid().optional(),
    text: z.string().trim().min(1).max(5000),
  }),
});
export type RealtimeVoiceSpeakMessage = z.infer<
  typeof RealtimeVoiceSpeakMessageSchema
>;

export const RealtimeVoicePauseMessageSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("offerloop.pause-turn"),
      data: z.object({ paused: z.boolean() }).strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("offerloop.pause-interview"),
      data: z.object({ paused: z.boolean() }).strict(),
    })
    .strict(),
]);
export type RealtimeVoicePauseMessage = z.infer<
  typeof RealtimeVoicePauseMessageSchema
>;

export const RealtimeVoicePlaybackStateSchema = z.enum([
  "started",
  "completed",
  "interrupted",
  "discarded",
]);
export type RealtimeVoicePlaybackState = z.infer<
  typeof RealtimeVoicePlaybackStateSchema
>;

export const RealtimeVoicePlaybackReasonSchema = z.enum([
  "user-speech",
  "new-turn",
  "session-released",
  "session-expired",
  "stale-turn",
  "connection-lost",
  "session-paused",
]);
export type RealtimeVoicePlaybackReason = z.infer<
  typeof RealtimeVoicePlaybackReasonSchema
>;

const RealtimeVoicePlaybackBaseSchema = z.object({
  type: z.literal("offerloop.playback"),
  utteranceId: z.string().trim().min(1).max(128),
  replyToTurnId: z.uuid().optional(),
  timestamp: IsoDateTimeSchema.optional(),
});

export const RealtimeVoicePlaybackEventSchema = z.discriminatedUnion(
  "state",
  [
    RealtimeVoicePlaybackBaseSchema.extend({
      state: z.literal("started"),
    }).strict(),
    RealtimeVoicePlaybackBaseSchema.extend({
      state: z.literal("completed"),
    }).strict(),
    RealtimeVoicePlaybackBaseSchema.extend({
      state: z.literal("interrupted"),
      reason: z.enum([
        "user-speech",
        "new-turn",
        "session-released",
        "session-expired",
        "connection-lost",
        "session-paused",
      ]),
    }).strict(),
    RealtimeVoicePlaybackBaseSchema.extend({
      state: z.literal("discarded"),
      reason: z.enum([
        "stale-turn",
        "session-released",
        "session-expired",
        "session-paused",
      ]),
    }).strict(),
  ],
);
export type RealtimeVoicePlaybackEvent = z.infer<
  typeof RealtimeVoicePlaybackEventSchema
>;

export const RealtimeVoiceOfferRequestSchema = z.object({
  sdp: z.string().min(1).max(1_000_000),
  type: z.literal("offer"),
  pc_id: z.string().trim().min(1).max(128).nullable().optional(),
  restart_pc: z.boolean().optional(),
});
export type RealtimeVoiceOfferRequest = z.infer<
  typeof RealtimeVoiceOfferRequestSchema
>;

/**
 * Next.js 服务端转发给内部 Voice Gateway `/api/offer` 的载荷。
 *
 * `inputMode` 必须来自会话创建时固定的模式，不能让浏览器通过 offer 重新指定。
 * 旧 Next.js 服务未发送该字段时，Voice Gateway 按 `auto` 兼容。
 */
export const RealtimeVoiceGatewayOfferRequestSchema =
  RealtimeVoiceOfferRequestSchema.extend({
    request_data: z.object({
      offerloopSessionId: z.uuid(),
      inputMode: RealtimeVoiceInputModeSchema.default("auto"),
    }),
  });
export type RealtimeVoiceGatewayOfferRequest = z.infer<
  typeof RealtimeVoiceGatewayOfferRequestSchema
>;

export const RealtimeVoiceOfferResponseSchema = z.object({
  sdp: z.string().min(1).max(1_000_000),
  type: z.literal("answer"),
  pc_id: z.string().trim().min(1).max(128),
});
export type RealtimeVoiceOfferResponse = z.infer<
  typeof RealtimeVoiceOfferResponseSchema
>;

export const RealtimeVoiceIceCandidateSchema = z.object({
  candidate: z.string().trim().min(1).max(4096),
  sdp_mid: z.string().trim().min(1).max(64),
  sdp_mline_index: z.number().int().min(0).max(64),
});
export type RealtimeVoiceIceCandidate = z.infer<
  typeof RealtimeVoiceIceCandidateSchema
>;

export const RealtimeVoiceIcePatchRequestSchema = z.object({
  pc_id: z.string().trim().min(1).max(128),
  candidates: z
    .array(RealtimeVoiceIceCandidateSchema)
    .min(1)
    .max(256),
});
export type RealtimeVoiceIcePatchRequest = z.infer<
  typeof RealtimeVoiceIcePatchRequestSchema
>;

export const RealtimeVoiceIcePatchResponseSchema = z.object({
  status: z.literal("success"),
});
export type RealtimeVoiceIcePatchResponse = z.infer<
  typeof RealtimeVoiceIcePatchResponseSchema
>;
