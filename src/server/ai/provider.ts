import OpenAI from "openai";
import type { z } from "zod";

export interface LlmMessage {
  role: "system" | "user";
  content: string;
}

export interface LlmProvider {
  readonly kind: "llm";
  completeJson<T>(messages: LlmMessage[], schema: z.ZodType<T>): Promise<T>;
}

class OpenAiCompatibleProvider implements LlmProvider {
  readonly kind = "llm" as const;
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(args: {
    apiKey: string;
    baseURL?: string;
    model: string;
    maxTokens: number;
    timeoutMs: number;
  }) {
    this.client = new OpenAI({
      apiKey: args.apiKey,
      baseURL: args.baseURL,
      maxRetries: 1,
      timeout: args.timeoutMs,
    });
    this.model = args.model;
    this.maxTokens = args.maxTokens;
  }

  async completeJson<T>(
    messages: LlmMessage[],
    schema: z.ZodType<T>,
  ): Promise<T> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages,
      response_format: { type: "json_object" },
      temperature: 0.35,
      max_tokens: this.maxTokens,
    });
    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error("模型没有返回内容");
    }
    return schema.parse(JSON.parse(content));
  }
}

export function getLlmProvider(): LlmProvider | null {
  if (
    process.env.LLM_PROVIDER !== "openai-compatible" ||
    !process.env.LLM_API_KEY
  ) {
    return null;
  }

  const maxTokens = Number(process.env.LLM_MAX_TOKENS ?? 1200);
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? 30_000);
  return new OpenAiCompatibleProvider({
    apiKey: process.env.LLM_API_KEY,
    baseURL: process.env.LLM_BASE_URL,
    model: process.env.LLM_MODEL || "gpt-4.1-mini",
    maxTokens: Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : 1200,
    timeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs >= 5_000 ? timeoutMs : 30_000,
  });
}
