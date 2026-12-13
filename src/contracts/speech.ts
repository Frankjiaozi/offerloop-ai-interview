import { z } from "zod";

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
