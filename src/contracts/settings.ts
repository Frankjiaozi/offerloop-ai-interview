import { z } from "zod";

export const LlmProviderSettingSchema = z.enum([
  "mock",
  "openai-compatible",
]);
export type LlmProviderSetting = z.infer<
  typeof LlmProviderSettingSchema
>;

export const LlmWireApiSchema = z.enum([
  "responses",
  "chat-completions",
]);
export type LlmWireApi = z.infer<typeof LlmWireApiSchema>;

export const ProviderSettingsSchema = z.object({
  provider: LlmProviderSettingSchema,
  wireApi: LlmWireApiSchema,
  baseUrl: z.string(),
  model: z.string(),
  maxTokens: z.number().int().positive(),
  timeoutMs: z.number().int().min(5000),
  speechLanguage: z.string(),
  hasApiKey: z.boolean(),
});
export type ProviderSettings = z.infer<typeof ProviderSettingsSchema>;

export const UpdateProviderSettingsSchema = z.object({
  provider: LlmProviderSettingSchema,
  wireApi: LlmWireApiSchema,
  baseUrl: z.url(),
  model: z.string().trim().min(1).max(120),
  maxTokens: z.number().int().min(128).max(8192),
  timeoutMs: z.number().int().min(5000).max(120000),
  speechLanguage: z.string().trim().min(2).max(32),
  apiKey: z
    .string()
    .trim()
    .min(8)
    .max(500)
    .regex(/^[^\r\n]+$/)
    .optional(),
  clearApiKey: z.boolean().default(false),
});
export type UpdateProviderSettings = z.input<
  typeof UpdateProviderSettingsSchema
>;

export const ProviderTestResultSchema = z.object({
  ok: z.boolean(),
  provider: LlmProviderSettingSchema,
  latencyMs: z.number().int().min(0),
  message: z.string(),
});
export type ProviderTestResult = z.infer<
  typeof ProviderTestResultSchema
>;

export const SaveProviderSettingsResponseSchema = z.object({
  settings: ProviderSettingsSchema,
  restartRequired: z.boolean(),
  message: z.string(),
});
export type SaveProviderSettingsResponse = z.infer<
  typeof SaveProviderSettingsResponseSchema
>;
