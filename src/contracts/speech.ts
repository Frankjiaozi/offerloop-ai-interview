import { z } from "zod";
import { IsoDateTimeSchema } from "./common";

export const AliyunNlsRegionSchema = z.enum([
  "cn-shanghai",
  "cn-beijing",
  "cn-shenzhen",
]);
export type AliyunNlsRegion = z.infer<typeof AliyunNlsRegionSchema>;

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

export const RealtimeVoiceSessionRequestSchema = z.object({
  interviewId: z.uuid(),
});
export type RealtimeVoiceSessionRequest = z.infer<
  typeof RealtimeVoiceSessionRequestSchema
>;

export const RealtimeVoiceSessionSchema = z.object({
  sessionId: z.uuid(),
  interviewId: z.uuid(),
  transport: z.literal("small-webrtc"),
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
    utteranceId: z.uuid(),
    replyToTurnId: z.uuid().optional(),
    text: z.string().trim().min(1).max(5000),
  }),
});
export type RealtimeVoiceSpeakMessage = z.infer<
  typeof RealtimeVoiceSpeakMessageSchema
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
]);
export type RealtimeVoicePlaybackReason = z.infer<
  typeof RealtimeVoicePlaybackReasonSchema
>;

export const RealtimeVoicePlaybackEventSchema = z
  .object({
    type: z.literal("offerloop.playback"),
    utteranceId: z.uuid(),
    replyToTurnId: z.uuid().optional(),
    state: RealtimeVoicePlaybackStateSchema,
    reason: RealtimeVoicePlaybackReasonSchema.optional(),
    timestamp: IsoDateTimeSchema.optional(),
  })
  .superRefine((event, context) => {
    const terminalFailure =
      event.state === "interrupted" || event.state === "discarded";
    if (terminalFailure && !event.reason) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "interrupted 或 discarded 事件必须说明原因",
      });
    }
    if (!terminalFailure && event.reason) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "started 或 completed 事件不能携带终止原因",
      });
    }
  });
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
