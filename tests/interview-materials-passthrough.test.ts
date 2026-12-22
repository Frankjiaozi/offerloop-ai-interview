import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CandidateMaterial } from "@/contracts/knowledge";
import { createDatabase } from "@/server/db/client";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { finishInterview } from "@/server/interview/operations/finish";
import {
  StoredMaterialSchema,
  StoredMaterialsSchema,
} from "@/server/interview/types";
import {
  formatMaterialsForPrompt,
  prepareMaterial,
} from "@/server/rag/materials";
import { findSessionById } from "@/server/repositories/session-repository";
import { seedDatabase } from "@/server/seed";

const aiMocks = vi.hoisted(() => ({
  generateInterviewerReply: vi.fn(),
  evaluateInterview: vi.fn(),
}));

vi.mock("@/server/ai/coach", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai/coach")>();
  return {
    ...actual,
    generateInterviewerReply: aiMocks.generateInterviewerReply,
  };
});

vi.mock("@/server/ai/evaluator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai/evaluator")>();
  return {
    ...actual,
    evaluateInterview: aiMocks.evaluateInterview,
  };
});

let db: ReturnType<typeof createDatabase>;

const resumeInput = {
  kind: "resume" as const,
  title: "我的简历",
  content: "三年 Java 后端开发经验，负责订单系统的重构与性能优化。",
};

function createSessionWithMaterial() {
  return createInterview(db, {
    roleSlug: "java-backend",
    difficulty: "mid",
    mode: "practice",
    questionCount: 3,
    durationMinutes: 20,
    focusAreas: [],
    materials: [resumeInput],
  });
}

beforeEach(async () => {
  process.env.LLM_PROVIDER = "mock";
  vi.spyOn(Math, "random").mockReturnValue(0);

  const actualEvaluator = await vi.importActual<
    typeof import("@/server/ai/evaluator")
  >("@/server/ai/evaluator");
  aiMocks.generateInterviewerReply.mockReset();
  aiMocks.generateInterviewerReply.mockResolvedValue(
    {
      action: "follow_up",
      reply: "能具体说说订单系统的边界吗？",
      assessment: "还缺少订单系统边界说明。",
      unresolvedPoints: ["订单系统边界"],
    },
  );
  aiMocks.evaluateInterview.mockReset();
  aiMocks.evaluateInterview.mockImplementation(
    actualEvaluator.evaluateInterview,
  );

  db = createDatabase(":memory:");
  seedDatabase(db);
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe("存储读取的 summary 归一", () => {
  it("旧数据缺少 summary 时，读取归一为空串", () => {
    const raw = StoredMaterialsSchema.parse([
      { kind: "resume", title: "旧简历", content: "旧材料内容" },
    ]);
    // schema 保留 optional：旧数据解析不报错，summary 可缺失
    expect(raw[0]?.summary).toBeUndefined();

    const session = createSessionWithMaterial();
    db.prepare(
      "UPDATE interview_sessions SET materials_json = ? WHERE id = ?",
    ).run(
      JSON.stringify([
        {
          id: "legacy-no-summary",
          kind: "resume",
          title: "旧简历",
          content: "旧材料内容",
        },
      ]),
      session.id,
    );
    const stored = findSessionById(db, session.id);
    expect(stored?.materials?.[0]?.summary).toBe("");
  });

  it("summary 为纯空白时，读取归一为空串", () => {
    const raw = StoredMaterialSchema.parse({
      kind: "jd",
      title: "旧 JD",
      content: "旧 JD 内容",
      summary: " \t\n ",
    });
    expect(raw.summary).toBe(" \t\n ");

    const session = createSessionWithMaterial();
    db.prepare(
      "UPDATE interview_sessions SET materials_json = ? WHERE id = ?",
    ).run(
      JSON.stringify([
        {
          id: "legacy-blank-summary",
          kind: "jd",
          title: "旧 JD",
          content: "旧 JD 内容",
          summary: " \t\n ",
        },
      ]),
      session.id,
    );
    const stored = findSessionById(db, session.id);
    expect(stored?.materials?.[0]?.summary).toBe("");
  });

  it("正常材料经 prepareMaterial 后摘要非空", () => {
    const prepared = prepareMaterial(resumeInput);

    expect(prepared.summary.trim().length).toBeGreaterThan(0);
  });

  it("summary 为空的材料不会被注入提示词", () => {
    const normal: CandidateMaterial = {
      kind: "resume",
      title: "正常简历",
      content: "负责订单系统重构。",
      summary: "负责订单系统重构。",
    };
    const empty: CandidateMaterial = {
      kind: "jd",
      title: "空摘要 JD",
      content: "JD 内容。",
      summary: "",
    };
    const blank: CandidateMaterial = {
      kind: "project",
      title: "空白摘要项目",
      content: "项目内容。",
      summary: "   ",
    };

    expect(formatMaterialsForPrompt([empty, blank])).toBe("");
    const block = formatMaterialsForPrompt([normal, empty, blank]);
    expect(block).toContain("正常简历");
    expect(block).not.toContain("空摘要 JD");
    expect(block).not.toContain("空白摘要项目");
  });
});

describe("B-3 材料透传", () => {
  it("提交回答时 coach 收到的 materials 来自 session.materials", async () => {
    const session = createSessionWithMaterial();
    await submitAnswer(db, session.id, {
      content: "因为 ArrayList 底层是动态数组，随机访问很快。",
      inputMode: "text",
      clientMessageId: "a3b4c5d6-e7f8-4a9b-8c0d-1e2f3a4b5c6d",
    });

    const stored = findSessionById(db, session.id);
    expect(stored?.materials?.[0]?.summary.trim().length).toBeGreaterThan(0);
    expect(aiMocks.generateInterviewerReply).toHaveBeenCalledTimes(1);

    const context = aiMocks.generateInterviewerReply.mock.calls[0]?.[0] as {
      materials?: CandidateMaterial[];
    };
    expect(context.materials).toEqual(stored?.materials);
    expect(context.materials?.[0]).toMatchObject({
      kind: "resume",
      title: "我的简历",
    });
  });

  it("结束面试时 evaluator 收到的 materials 来自 session.materials", async () => {
    const session = createSessionWithMaterial();
    await submitAnswer(db, session.id, {
      content: "因为 ArrayList 底层是动态数组，随机访问很快。",
      inputMode: "text",
      clientMessageId: "b4c5d6e7-f8a9-4b0c-9d1e-2f3a4b5c6d7e",
    });

    const stored = findSessionById(db, session.id);
    const report = await finishInterview(db, session.id);

    expect(aiMocks.evaluateInterview).toHaveBeenCalledTimes(1);
    const args = aiMocks.evaluateInterview.mock.calls[0]?.[0] as {
      materials?: CandidateMaterial[];
    };
    expect(args.materials).toEqual(stored?.materials);
    expect(args.materials?.[0]?.summary).toBe(stored?.materials?.[0]?.summary);
    expect(report.dimensions).toHaveLength(5);
  });

  it("历史材料缺少 summary 时读取归一为空串，透传与生成报告不抛异常", async () => {
    const session = createSessionWithMaterial();
    db.prepare(
      "UPDATE interview_sessions SET materials_json = ? WHERE id = ?",
    ).run(
      JSON.stringify([
        {
          id: "legacy-material-1",
          kind: "resume",
          title: "旧版简历",
          content: "旧版简历内容，没有 summary 字段。",
        },
      ]),
      session.id,
    );

    const stored = findSessionById(db, session.id);
    expect(stored?.materials?.[0]?.summary).toBe("");

    await submitAnswer(db, session.id, {
      content: "因为 ArrayList 底层是动态数组，随机访问很快。",
      inputMode: "text",
      clientMessageId: "c5d6e7f8-a9b0-4c1d-8e2f-3a4b5c6d7e8f",
    });
    const context = aiMocks.generateInterviewerReply.mock.calls[0]?.[0] as {
      materials?: CandidateMaterial[];
    };
    expect(context.materials?.[0]).toMatchObject({
      title: "旧版简历",
      summary: "",
    });

    const report = await finishInterview(db, session.id);
    const args = aiMocks.evaluateInterview.mock.calls[0]?.[0] as {
      materials?: CandidateMaterial[];
    };
    expect(args.materials?.[0]).toMatchObject({
      title: "旧版简历",
      summary: "",
    });
    expect(report.dimensions).toHaveLength(5);
  });
});
