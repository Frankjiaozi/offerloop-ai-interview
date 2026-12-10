import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  LlmProviderSettingSchema,
  LlmWireApiSchema,
  ProviderSettingsSchema,
  UpdateProviderSettingsSchema,
  type ProviderSettings,
  type ProviderTestResult,
} from "@/contracts";

const DEFAULT_ENV_PATH = path.join(process.cwd(), ".env.local");

function parseEnv(content: string) {
  const values = new Map<string, string>();
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

function readEnv(envPath: string) {
  return existsSync(envPath)
    ? parseEnv(readFileSync(envPath, "utf8"))
    : new Map<string, string>();
}

function envValue(
  values: Map<string, string>,
  key: string,
  fallback?: string,
) {
  return values.get(key) ?? process.env[key] ?? fallback ?? "";
}

function positiveInteger(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function serializeEnvValue(value: string) {
  if (/^[A-Za-z0-9_./:+,@-]*$/.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}

function writeEnvValues(
  envPath: string,
  updates: Record<string, string>,
) {
  const existing = existsSync(envPath)
    ? readFileSync(envPath, "utf8")
    : "";
  const seen = new Set<string>();
  const lines = existing.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (!match || !(match[1] in updates)) {
      return line;
    }
    seen.add(match[1]);
    return `${match[1]}=${serializeEnvValue(updates[match[1]])}`;
  });
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      lines.push(`${key}=${serializeEnvValue(value)}`);
    }
  }
  const temporaryPath = `${envPath}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, `${lines.join("\n").replace(/\n+$/, "")}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  renameSync(temporaryPath, envPath);
}

export function getProviderSettings(
  envPath = DEFAULT_ENV_PATH,
): ProviderSettings {
  const values = readEnv(envPath);
  const provider = LlmProviderSettingSchema.safeParse(
    envValue(values, "LLM_PROVIDER", "openai-compatible"),
  );
  const wireApi = LlmWireApiSchema.safeParse(
    envValue(values, "LLM_WIRE_API", "responses"),
  );
  return ProviderSettingsSchema.parse({
    provider: provider.success ? provider.data : "openai-compatible",
    wireApi: wireApi.success ? wireApi.data : "responses",
    baseUrl: envValue(
      values,
      "LLM_BASE_URL",
      "http://127.0.0.1:57321/v1",
    ),
    model: envValue(values, "LLM_MODEL", "deepseek-v4.1-flash"),
    maxTokens: positiveInteger(
      envValue(values, "LLM_MAX_TOKENS", "1200"),
      1200,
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

  const values = readEnv(envPath);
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
