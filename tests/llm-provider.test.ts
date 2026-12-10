import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { getLlmProvider } from "@/server/ai/provider";

const originalProvider = process.env.LLM_PROVIDER;
const originalBaseUrl = process.env.LLM_BASE_URL;
const originalApiKey = process.env.LLM_API_KEY;
const originalModel = process.env.LLM_MODEL;
const originalMaxTokens = process.env.LLM_MAX_TOKENS;
const originalWireApi = process.env.LLM_WIRE_API;

afterEach(() => {
  process.env.LLM_PROVIDER = originalProvider;
  process.env.LLM_BASE_URL = originalBaseUrl;
  process.env.LLM_API_KEY = originalApiKey;
  process.env.LLM_MODEL = originalModel;
  process.env.LLM_MAX_TOKENS = originalMaxTokens;
  process.env.LLM_WIRE_API = originalWireApi;
});

describe("OpenAI-compatible 模型适配", () => {
  it("通过兼容 Chat Completions 的 HTTP 接口完成 JSON 结构化调用", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/chat/completions");
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        const payload = JSON.parse(body) as { max_tokens?: number };
        expect(payload.max_tokens).toBe(900);
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            id: "chatcmpl-test",
            object: "chat.completion",
            created: 1,
            model: "test-model",
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: {
                  role: "assistant",
                  content: JSON.stringify({ reply: "模型已连接" }),
                },
              },
            ],
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("测试服务器启动失败");
    }

    process.env.LLM_PROVIDER = "openai-compatible";
    process.env.LLM_WIRE_API = "chat-completions";
    process.env.LLM_BASE_URL = `http://127.0.0.1:${address.port}`;
    process.env.LLM_API_KEY = "test-key";
    process.env.LLM_MODEL = "test-model";
    process.env.LLM_MAX_TOKENS = "900";

    const provider = getLlmProvider();
    expect(provider).not.toBeNull();
    const result = await provider!.completeJson(
      [{ role: "user", content: "ping" }],
      z.object({ reply: z.string() }),
    );
    expect(result.reply).toBe("模型已连接");
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  it("支持 OpenCode Go 的 Responses API 结构化调用", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/responses");
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        const payload = JSON.parse(body) as {
          model?: string;
          max_output_tokens?: number;
        };
        expect(payload.model).toBe("deepseek-v4.1-flash");
        expect(payload.max_output_tokens).toBe(700);
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            id: "resp-test",
            object: "response",
            status: "completed",
            model: "deepseek-v4.1-flash",
            output_text: JSON.stringify({ reply: "OpenCode Go 已连接" }),
            output: [],
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("测试服务器启动失败");
    }

    process.env.LLM_PROVIDER = "openai-compatible";
    process.env.LLM_WIRE_API = "responses";
    process.env.LLM_BASE_URL = `http://127.0.0.1:${address.port}`;
    process.env.LLM_API_KEY = "test-key";
    process.env.LLM_MODEL = "deepseek-v4.1-flash";
    process.env.LLM_MAX_TOKENS = "700";

    const provider = getLlmProvider();
    const result = await provider!.completeJson(
      [{ role: "user", content: "ping" }],
      z.object({ reply: z.string() }),
    );
    expect(result.reply).toBe("OpenCode Go 已连接");
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });
});
