import {
  DEEPSEEK_PROVIDER_DEFAULTS,
  LlmProviderSettingSchema,
  LlmWireApiSchema,
  MAX_LLM_OUTPUT_TOKENS,
  OPENAI_COMPATIBLE_PROVIDER_DEFAULTS,
  ProviderSettingsSchema,
  UpdateProviderSettingsSchema,
  type ProviderSettings,
  type ProviderTestResult,
} from "@/contracts/settings";
import {
  DEFAULT_ENV_PATH,
  envValue,
  readEnvFile,
  writeEnvValues,
} from "./env-file";

function positiveInteger(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getProviderSettings(
  envPath = DEFAULT_ENV_PATH,
): ProviderSettings {
  const values = readEnvFile(envPath);
  const provider = LlmProviderSettingSchema.safeParse(
    envValue(values, "LLM_PROVIDER", "openai-compatible"),
  );
  const wireApi = LlmWireApiSchema.safeParse(
    envValue(values, "LLM_WIRE_API", ""),
  );
  const selectedProvider = provider.success
    ? provider.data
    : "openai-compatible";
  const defaults =
    selectedProvider === "deepseek"
      ? DEEPSEEK_PROVIDER_DEFAULTS
      : OPENAI_COMPATIBLE_PROVIDER_DEFAULTS;
  return ProviderSettingsSchema.parse({
    provider: selectedProvider,
    wireApi: wireApi.success ? wireApi.data : defaults.wireApi,
    baseUrl: envValue(values, "LLM_BASE_URL", defaults.baseUrl),
    model: envValue(values, "LLM_MODEL", defaults.model),
    maxTokens: Math.min(
      MAX_LLM_OUTPUT_TOKENS,
      positiveInteger(envValue(values, "LLM_MAX_TOKENS", "2400"), 2400),
    ),
    timeoutMs: positiveInteger(
      envValue(values, "LLM_TIMEOUT_MS", "30000"),
      30_000,
    ),
    speechLanguage: envValue(
      values,
      "NEXT_PUBLIC_SPEECH_LANGUAGE",
      "zh-CN",
    ),
    hasApiKey: Boolean(envValue(values, "LLM_API_KEY")),
  });
}

export function saveProviderSettings(
  input: unknown,
  envPath = DEFAULT_ENV_PATH,
) {
  const parsed = UpdateProviderSettingsSchema.parse(input);
  const updates: Record<string, string> = {
    LLM_PROVIDER: parsed.provider,
    LLM_WIRE_API: parsed.wireApi,
    LLM_BASE_URL: parsed.baseUrl,
    LLM_MODEL: parsed.model,
    LLM_MAX_TOKENS: String(parsed.maxTokens),
    LLM_TIMEOUT_MS: String(parsed.timeoutMs),
    NEXT_PUBLIC_SPEECH_LANGUAGE: parsed.speechLanguage,
  };
  if (parsed.clearApiKey) {
    updates.LLM_API_KEY = "";
  } else if (parsed.apiKey) {
    updates.LLM_API_KEY = parsed.apiKey;
  }
  writeEnvValues(envPath, updates);
  return getProviderSettings(envPath);
}

export async function testProviderSettings(
  input: unknown,
  envPath = DEFAULT_ENV_PATH,
): Promise<ProviderTestResult> {
  const parsed = UpdateProviderSettingsSchema.parse(input);
  if (parsed.provider === "mock") {
    return {
      ok: true,
      provider: "mock",
      latencyMs: 0,
      message: "离线规则提供方可用，不需要 API Key。",
    };
  }

  const values = readEnvFile(envPath);
  const apiKey =
    parsed.apiKey || envValue(values, "LLM_API_KEY", "");
  if (!apiKey) {
    return {
      ok: false,
      provider: parsed.provider,
      latencyMs: 0,
      message: "尚未提供 API Key。",
    };
  }

  const baseUrl = parsed.baseUrl.replace(/\/+$/, "");
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : parsed.wireApi === "responses"
      ? baseUrl.endsWith("/responses")
        ? baseUrl
        : `${baseUrl}/responses`
      : `${baseUrl}/chat/completions`;
  const startedAt = Date.now();
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        parsed.wireApi === "responses"
          ? {
              model: parsed.model,
              input: "只回复 OK",
              max_output_tokens: 16,
            }
          : {
              model: parsed.model,
              messages: [
                {
                  role: "user",
                  content: "只回复 OK",
                },
              ],
              max_tokens: 16,
              temperature: 0,
            },
      ),
      signal: AbortSignal.timeout(parsed.timeoutMs),
    });
    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return {
        ok: false,
        provider: parsed.provider,
        latencyMs,
        message: `连接失败，服务返回 HTTP ${response.status}。`,
      };
    }
    const payload = (await response.json()) as unknown;
    const valid =
      typeof payload === "object" &&
      payload !== null &&
      (parsed.wireApi === "responses"
        ? "output_text" in payload || "output" in payload
        : "choices" in payload);
    return {
      ok: valid,
      provider: parsed.provider,
      latencyMs,
      message: valid
        ? `模型连接成功，兼容 ${parsed.wireApi} 响应。`
        : `服务返回了响应，但格式不是预期的 ${parsed.wireApi}。`,
    };
  } catch (error) {
    return {
      ok: false,
      provider: parsed.provider,
      latencyMs: Date.now() - startedAt,
      message:
        error instanceof Error
          ? `连接失败：${error.message}`
          : "连接失败。",
    };
  }
}
