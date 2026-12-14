import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "@/server/db/client";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { finishInterview } from "@/server/interview/operations/finish";
import { getInterview } from "@/server/interview/operations/queries";
import { seedDatabase } from "@/server/seed";
import { recoverStaleLocks } from "@/server/repositories/session-repository";

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  process.env.LLM_PROVIDER = "mock";
  // 固定随机种子，消除 chooseQuestions 内部 shuffle 带来的随机抖动，
  // 使选题结果在每次运行时保持稳定，同时保留选题的完整真实逻辑。
  vi.spyOn(Math, "random").mockReturnValue(0);
  db = createDatabase(":memory:");
  seedDatabase(db);
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe("多轮面试状态机", () => {
  it("创建会话并产生第一道岗位问题", () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: ["事务"],
    });

    expect(session.currentQuestion).not.toBeNull();
    expect(session.currentQuestion?.prompt).toContain("事务");
    expect(session.messages).toHaveLength(1);
    expect(session.messages?.[0].role).toBe("interviewer");
    expect(session.questionCount).toBe(3);
  });

  it("短回答触发追问，重复提交同一 clientMessageId 不会重复写入", async () => {
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    const clientMessageId = "c4c7294b-fb57-4c75-b2bf-85277eafce78";

    const first = await submitAnswer(db, session.id, {
      content: "因为浏览器会按顺序执行任务。",
      inputMode: "text",
      clientMessageId,
    });
    const duplicate = await submitAnswer(db, session.id, {
      content: "因为浏览器会按顺序执行任务。",
      inputMode: "text",
      clientMessageId,
    });

    expect(first.usedFollowUp).toBe(true);
    expect(first.currentQuestionIndex).toBe(0);
    expect(duplicate.candidateMessage.id).toBe(first.candidateMessage.id);
    expect(getInterview(db, session.id).messages).toHaveLength(3);
  });

  it("并发提交不同回答时只允许一个请求推进状态", async () => {
    const session = createInterview(db, {
      roleSlug: "python-algorithm",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });

    const results = await Promise.allSettled([
      submitAnswer(db, session.id, {
        content: "我会使用哈希表一次遍历，时间复杂度 O(n)。",
        inputMode: "text",
        clientMessageId: "64c671db-c855-4a7c-ad6a-f6a875d21c1b",
      }),
      submitAnswer(db, session.id, {
        content: "我会使用双指针从两端向中间移动。",
        inputMode: "text",
        clientMessageId: "4a1df2f4-3d84-4d7b-b661-d6e4ad9f0255",
      }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const answers = getInterview(db, session.id).messages?.filter(
      (message) => message.role === "candidate",
    );
    expect(answers).toHaveLength(1);
  });

  it("超过十分钟的处理锁会被自动回收", () => {
    const session = createInterview(db, {
      roleSlug: "qa-engineer",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    db.prepare(`
      UPDATE interview_sessions
      SET processing_client_message_id = 'stale-answer',
          processing_claimed_at = ?,
          finishing_token = 'stale-finish',
          finishing_started_at = ?
      WHERE id = ?
    `).run(
      "2020-01-01T00:00:00.000Z",
      "2020-01-01T00:00:00.000Z",
      session.id,
    );

    expect(recoverStaleLocks(db)).toBeGreaterThanOrEqual(1);
    const row = db.prepare(`
      SELECT processing_client_message_id, finishing_token
      FROM interview_sessions WHERE id = ?
    `).get(session.id) as {
      processing_client_message_id: string | null;
      finishing_token: string | null;
    };
    expect(row.processing_client_message_id).toBeNull();
    expect(row.finishing_token).toBeNull();
  });

  it("超过计划时长后拒绝新的回答", async () => {
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 5,
      focusAreas: [],
    });
    db.prepare(
      "UPDATE interview_sessions SET started_at = ? WHERE id = ?",
    ).run("2020-01-01T00:00:00.000Z", session.id);

    await expect(
      submitAnswer(db, session.id, {
        content: "这是一段已经超过面试时间后才提交的回答。",
        inputMode: "text",
        clientMessageId: "f45f8f8a-e6f7-491c-82a3-12bc3abf4be6",
      }),
    ).rejects.toMatchObject({ code: "SESSION_TIME_EXPIRED" });
  });

  it("不传 materials 的完整面试流程（创建→回答→结束）正常生成报告", async () => {
    // 模拟旧版本用户：创建请求完全不携带 materials 字段。
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });

    // 会话创建成功，第一道问题来自固定题库（随机种子已固定，选题稳定）。
    expect(session.currentQuestion).not.toBeNull();
    expect(session.currentQuestion?.prompt.length).toBeGreaterThan(0);
    expect(session.questionCount).toBe(3);

    // 提交一条短回答，应触发追问而非直接进入下一题。
    const answer = await submitAnswer(db, session.id, {
      content: "因为 ArrayList 底层是动态数组，随机访问很快。",
      inputMode: "text",
      clientMessageId: "3f1a9c2e-6d4b-4c7a-9e1f-2b8d0a7c5e46",
    });
    expect(answer.usedFollowUp).toBe(true);
    expect(answer.interviewerMessage.content.length).toBeGreaterThan(0);

    // 结束面试并生成报告（至少一条候选回答，mock 模式下走规则评分）。
    const report = await finishInterview(db, session.id);
    expect(report.sessionId).toBe(session.id);
    expect(report.overallScore).toBeGreaterThanOrEqual(0);
    expect(report.overallScore).toBeLessThanOrEqual(100);
    expect(report.questionReviews.length).toBeGreaterThan(0);

    // 会话已进入 completed 状态。
    const finished = getInterview(db, session.id);
    expect(finished.status).toBe("completed");
  });

  it("创建面试传入一条材料时，materials 落库且 summary 非空、字段保留", () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
      materials: [
        {
          kind: "resume",
          title: "我的简历",
          content: "三年 Java 后端开发经验，负责订单系统的重构与性能优化。",
        },
      ],
    });

    // 公开响应不含 materials，直接查库确认持久化结果。
    const row = db
      .prepare("SELECT materials_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { materials_json: string };
    const materials = JSON.parse(row.materials_json) as Array<{
      id: string;
      kind: string;
      title: string;
      content: string;
      summary?: string;
    }>;

    // 材料已被持久化，且 summary 由 prepareMaterial 生成（非空）。
    expect(materials).toHaveLength(1);
    expect(materials[0].kind).toBe("resume");
    expect(materials[0].title).toBe("我的简历");
    expect(materials[0].content).toContain("Java 后端开发经验");
    expect(typeof materials[0].summary === "string" && materials[0].summary.length > 0).toBe(
      true,
    );
  });

  it("创建面试不传 materials 时，落库为空数组", () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });

    const row = db
      .prepare("SELECT materials_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { materials_json: string };
    expect(JSON.parse(row.materials_json)).toEqual([]);
  });
});
