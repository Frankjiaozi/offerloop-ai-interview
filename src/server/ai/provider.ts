import type { z } from "zod";
import {
  DEEPSEEK_PROVIDER_DEFAULTS,
  MAX_LLM_OUTPUT_TOKENS,
  OPENAI_COMPATIBLE_PROVIDER_DEFAULTS,
  type LlmWireApi,
} from "@/contracts/settings";

export interface LlmMessage {
  role: "system" | "user";
  content: string;
}

export interface LlmProvider {
  readonly kind: "llm";
  completeJson<T>(
    messages: LlmMessage[],
    schema: z.ZodType<T>,
    options?: { maxAttempts?: number },
  ): Promise<T>;
}

type WireApi = LlmWireApi;

function stripJsonFence(content: string) {
  return content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
}

function extractResponseText(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") {
    return record.output_text;
  }
  if (!Array.isArray(record.output)) {
    return "";
  }
  for (const item of record.output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as Record<string, unknown>).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const partRecord = part as Record<string, unknown>;
      if (
        partRecord.type === "output_text" &&
        typeof partRecord.text === "string"
      ) {
        return partRecord.text;
      }
    }
  }
  return "";
}

function extractChatText(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") {
    return "";
  }
  const message = (choices[0] as Record<string, unknown>).message;
  if (!message || typeof message !== "object") {
    return "";
  }
  const content = (message as Record<string, unknown>).content;
  return typeof content === "string" ? content : "";
}

class OpenAiCompatibleProvider implements LlmProvider {
  readonly kind = "llm" as const;

  constructor(
    private readonly args: {
      apiKey: string;
      baseURL: string;
      model: string;
      wireApi: WireApi;
      maxTokens: number;
      timeoutMs: number;
    },
  ) {}

  async completeJson<T>(
    messages: LlmMessage[],
    schema: z.ZodType<T>,
    options?: { maxAttempts?: number },
  ): Promise<T> {
    const endpoint = this.endpoint();
    const system = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");
    const user = messages
      .filter((message) => message.role === "user")
      .map((message) => message.content)
      .join("\n\n");
    const body =
      this.args.wireApi === "responses"
        ? {
            model: this.args.model,
            instructions: system || undefined,
            input: user,
            max_output_tokens: this.args.maxTokens,
            temperature: 0.35,
          }
        : {
            model: this.args.model,
            messages,
            response_format: { type: "json_object" },
            temperature: 0.35,
            max_tokens: this.args.maxTokens,
          };

    let lastError: unknown;
    const maxAttempts = Math.max(1, Math.min(3, options?.maxAttempts ?? 2));
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.args.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(this.args.timeoutMs),
        });
        if (!response.ok) {
          throw new Error(`模型服务返回 HTTP ${response.status}`);
        }
        const payload = (await response.json()) as unknown;
        const content =
          this.args.wireApi === "responses"
            ? extractResponseText(payload)
            : extractChatText(payload);
        if (!content) {
          throw new Error("模型没有返回可解析文本");
        }
        return schema.parse(JSON.parse(stripJsonFence(content)));
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error("模型调用失败");
  }

  private endpoint() {
    const base = this.args.baseURL.replace(/\/+$/, "");
    if (base.endsWith("/responses") || base.endsWith("/chat/completions")) {
      return base;
    }
    return `${base}/${
      this.args.wireApi === "responses" ? "responses" : "chat/completions"
    }`;
  }
}

export function getLlmProvider(): LlmProvider | null {
  const provider = process.env.LLM_PROVIDER;
  if (
    (provider !== "openai-compatible" && provider !== "deepseek") ||
    !process.env.LLM_API_KEY
  ) {
    return null;
  }

  const defaults =
    provider === "deepseek"
      ? DEEPSEEK_PROVIDER_DEFAULTS
      : OPENAI_COMPATIBLE_PROVIDER_DEFAULTS;
  const maxTokens = Number(process.env.LLM_MAX_TOKENS ?? 2400);
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? 30_000);
  const requestedWireApi =
    process.env.LLM_WIRE_API === "chat-completions"
      ? "chat-completions"
      : process.env.LLM_WIRE_API === "responses"
        ? "responses"
        : defaults.wireApi;
  return new OpenAiCompatibleProvider({
    apiKey: process.env.LLM_API_KEY,
    baseURL: process.env.LLM_BASE_URL || defaults.baseUrl,
    model: process.env.LLM_MODEL || defaults.model,
    wireApi: requestedWireApi,
    maxTokens:
      Number.isFinite(maxTokens) && maxTokens > 0
        ? Math.min(MAX_LLM_OUTPUT_TOKENS, maxTokens)
        : 2400,
    timeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs >= 5_000 ? timeoutMs : 30_000,
  });
}
