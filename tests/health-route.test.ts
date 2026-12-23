import { afterEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  prepare: vi.fn((sql: string) => ({
    get: () => ({
      count: sql.includes("roles") ? 4 : 40,
    }),
  })),
}));

vi.mock("@/server/db/runtime", () => ({
  getReadyDatabase: () => database,
}));

import { GET } from "@/app/api/health/route";

afterEach(() => {
  vi.unstubAllEnvs();
  database.prepare.mockClear();
});

describe("GET /api/health 模型提供方状态", () => {
  it.each([
    ["mock", "test-key", "mock"],
    ["openai-compatible", "test-key", "llm"],
    ["deepseek", "test-key", "llm"],
    ["deepseek", "", "mock"],
  ])(
    "provider=%s、apiKey=%s 时返回 %s",
    async (provider, apiKey, expected) => {
      vi.stubEnv("LLM_PROVIDER", provider);
      vi.stubEnv("LLM_API_KEY", apiKey);

      const response = await GET();

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        status: "ok",
        database: "connected",
        roles: 4,
        questions: 40,
        llmProvider: expected,
      });
    },
  );
});
