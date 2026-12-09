import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { getLlmProvider } from "@/server/ai/provider";

const originalProvider = process.env.LLM_PROVIDER;
const originalBaseUrl = process.env.LLM_BASE_URL;
const originalApiKey = process.env.LLM_API_KEY;
const originalModel = process.env.LLM_MODEL;

afterEach(() => {
  process.env.LLM_PROVIDER = originalProvider;
  process.env.LLM_BASE_URL = originalBaseUrl;
  process.env.LLM_API_KEY = originalApiKey;
  process.env.LLM_MODEL = originalModel;
});

describe("OpenAI-compatible 模型适配", () => {
  it("通过兼容 Chat Completions 的 HTTP 接口完成 JSON 结构化调用", async () => {
    const server = createServer((request, response) => {
      expect(request.url).toBe("/chat/completions");
      request.resume();
      request.on("end", () => {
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
    process.env.LLM_BASE_URL = `http://127.0.0.1:${address.port}`;
    process.env.LLM_API_KEY = "test-key";
    process.env.LLM_MODEL = "test-model";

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
});
