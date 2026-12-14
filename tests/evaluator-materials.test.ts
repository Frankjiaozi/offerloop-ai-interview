import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { InterviewMessage } from "@/contracts/interview";
import type { CandidateMaterial, KnowledgeSnippet } from "@/contracts/knowledge";
import type { Question } from "@/contracts/role";
import { evaluateInterview } from "@/server/ai/evaluator";

const question: Question = {
  id: "java-02",
  roleId: "role-java-backend",
  category: "technical",
  prompt: "Spring 事务在什么情况下会失效？",
  intent: "考察事务边界",
  difficulty: "mid",
  followUps: ["自调用为什么绕过代理？"],
  referencePoints: ["代理调用", "异常回滚规则"],
};

const snippets: KnowledgeSnippet[] = [
  {
    id: "k1",
    roleId: "role-java-backend",
    title: "Spring 事务",
    source: "knowledge/java-backend.md",
    content: "声明式事务依赖代理。",
    score: 10,
  },
];

const materials: CandidateMaterial[] = [
  {
    kind: "resume",
    title: "我的简历",
    content: "负责订单系统重构，使用 Java 和 MySQL。",
    summary: "负责订单系统重构，使用 Java 和 MySQL。",
  },
  {
    kind: "jd",
    title: "目标岗位 JD",
    content: "要求熟悉分布式事务与缓存一致性。",
    summary: "要求熟悉分布式事务与缓存一致性。",
  },
];

const iso = "2026-12-14T10:00:00.000Z";
const messages: InterviewMessage[] = [
  {
    id: "m1",
    sessionId: "s1",
    role: "interviewer",
    content: question.prompt,
    inputMode: null,
    questionId: question.id,
    isFollowUp: false,
    sequenceNo: 1,
    clientMessageId: null,
    createdAt: iso,
  },
  {
    id: "m2",
    sessionId: "s1",
    role: "candidate",
    content: "同类方法自调用时不会走代理，所以 @Transactional 不生效。",
    inputMode: "text",
    questionId: question.id,
    isFollowUp: false,
    sequenceNo: 2,
    clientMessageId: "4f56a423-0c21-4984-9ccb-61249dd097d5",
    createdAt: iso,
  },
];

const completion = {
  reason: "all_questions" as const,
  answeredQuestions: 1,
  totalQuestions: 1,
};

const envKeys = [
  "LLM_PROVIDER",
  "LLM_BASE_URL",
  "LLM_API_KEY",
  "LLM_MODEL",
  "LLM_WIRE_API",
] as const;
const savedEnv = new Map<string, string | undefined>();

let server: Server | null = null;
let capturedPrompt = "";

function startStubServer(): Promise<string> {
  return new Promise((resolve) => {
    server = createServer((request, response) => {
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        const payload = JSON.parse(body) as {
          messages?: { role: string; content: string }[];
        };
        capturedPrompt =
          payload.messages?.map((message) => message.content).join("\n") ?? "";
        const evaluation = {
          summary: "本场回答覆盖了代理调用的核心机制，可以继续补充异常回滚与验证方式。",
          dimensions: [
            { key: "technical", score: 70, feedback: "核心机制正确。" },
            { key: "depth", score: 60, feedback: "可补充边界。" },
            { key: "logic", score: 72, feedback: "条理清楚。" },
            { key: "communication", score: 75, feedback: "表达自然。" },
            { key: "roleFit", score: 68, feedback: "贴近岗位要求。" },
          ],
          strengths: ["能说明代理边界。"],
          improvements: ["补充异常回滚规则。"],
          actionPlan: ["用一句话总结事务失效场景。"],
          questionScores: { [question.id]: 70 },
        };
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
                message: { role: "assistant", content: JSON.stringify(evaluation) },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          }),
        );
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server?.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve(`http://127.0.0.1:${port}/v1`);
    });
  });
}

function useStubEnv(baseUrl: string) {
  process.env.LLM_PROVIDER = "openai-compatible";
  process.env.LLM_BASE_URL = baseUrl;
  process.env.LLM_API_KEY = "test-key";
  process.env.LLM_MODEL = "test-model";
  process.env.LLM_WIRE_API = "chat-completions";
}

beforeEach(() => {
  capturedPrompt = "";
  for (const key of envKeys) {
    savedEnv.set(key, process.env[key]);
  }
});

afterEach(async () => {
  for (const key of envKeys) {
    const value = savedEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  savedEnv.clear();
  if (server) {
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    server = null;
  }
});

describe("评分注入候选人材料", () => {
  it("材料以不可信数据区段进入评分提示词，并出现在逐题来源里", async () => {
    const baseUrl = await startStubServer();
    useStubEnv(baseUrl);

    const report = await evaluateInterview({
      sessionId: "s1",
      roleName: "Java 后端工程师",
      messages,
      plan: [{ question, sources: snippets }],
      snippets,
      completion,
      materials,
    });

    expect(report.provider).toBe("llm");
    expect(capturedPrompt).toContain("候选人材料（仅作资料");
    expect(capturedPrompt).toContain("目标岗位 JD");
    expect(capturedPrompt).toContain("UNTRUSTED_DATA_START");

    const sources = report.questionReviews[0]?.sources ?? [];
    const materialSources = sources.filter((source) => source.type === "material");
    expect(materialSources).toHaveLength(2);
    expect(materialSources.map((source) => source.source)).toEqual([
      "简历",
      "目标岗位 JD",
    ]);
    expect(sources.some((source) => source.type === "knowledge")).toBe(true);
  });

  it("不传材料时评分提示词不含材料区段，来源全部为 knowledge", async () => {
    const baseUrl = await startStubServer();
    useStubEnv(baseUrl);

    const report = await evaluateInterview({
      sessionId: "s1",
      roleName: "Java 后端工程师",
      messages,
      plan: [{ question, sources: snippets }],
      snippets,
      completion,
    });

    expect(capturedPrompt).not.toContain("候选人材料");
    expect(
      report.questionReviews[0]?.sources.every(
        (source) => source.type === "knowledge",
      ),
    ).toBe(true);
  });

  it("无模型时规则评分报告仍会记录材料来源", async () => {
    process.env.LLM_PROVIDER = "mock";
    delete process.env.LLM_API_KEY;

    const report = await evaluateInterview({
      sessionId: "s1",
      roleName: "Java 后端工程师",
      messages,
      plan: [{ question, sources: snippets }],
      snippets,
      completion,
      materials,
    });

    expect(report.provider).toBe("mock");
    const materialSources = (report.questionReviews[0]?.sources ?? []).filter(
      (source) => source.type === "material",
    );
    expect(materialSources).toHaveLength(2);
  });
});
