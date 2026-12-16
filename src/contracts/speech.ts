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
    .regex(/^\/api\/speech\/realtime\/sessions\/[^/]+\/offer$/),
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
  turnId: z.string().trim().min(1).max(128),
  text: z.string().trim().min(1).max(5000),
  timestamp: IsoDateTimeSchema.optional(),
});
export type RealtimeVoiceUserTurnMessage = z.infer<
  typeof RealtimeVoiceUserTurnMessageSchema
>;

export const RealtimeVoiceSpeakMessageSchema = z.object({
  type: z.literal("offerloop.speak"),
  data: z.object({
    text: z.string().trim().min(1).max(5000),
  }),
});
export type RealtimeVoiceSpeakMessage = z.infer<
  typeof RealtimeVoiceSpeakMessageSchema
>;
