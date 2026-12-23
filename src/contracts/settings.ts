import { z } from "zod";

export const LlmProviderSettingSchema = z.enum([
  "mock",
  "openai-compatible",
  "deepseek",
]);
export type LlmProviderSetting = z.infer<
  typeof LlmProviderSettingSchema
>;

export const LlmWireApiSchema = z.enum([
  "responses",
  "chat-completions",
]);
export type LlmWireApi = z.infer<typeof LlmWireApiSchema>;

export const MAX_LLM_OUTPUT_TOKENS = 384_000;

export const OPENAI_COMPATIBLE_PROVIDER_DEFAULTS = {
  wireApi: "responses",
  baseUrl: "http://127.0.0.1:57321/v1",
  model: "deepseek-v4.1-flash",
} as const satisfies {
  wireApi: LlmWireApi;
  baseUrl: string;
  model: string;
};

export const DEEPSEEK_PROVIDER_DEFAULTS = {
  wireApi: "responses",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-flash",
} as const satisfies {
  wireApi: LlmWireApi;
  baseUrl: string;
  model: string;
};

export const ProviderSettingsSchema = z.object({
  provider: LlmProviderSettingSchema,
  wireApi: LlmWireApiSchema,
  baseUrl: z.string(),
  model: z.string(),
  maxTokens: z.number().int().positive().max(MAX_LLM_OUTPUT_TOKENS),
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
  maxTokens: z.number().int().min(128).max(MAX_LLM_OUTPUT_TOKENS),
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
