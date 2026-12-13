import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { getInterview } from "@/server/interview/operations/queries";
import { seedDatabase } from "@/server/seed";
import { recoverStaleLocks } from "@/server/repositories/session-repository";

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  process.env.LLM_PROVIDER = "mock";
  db = createDatabase(":memory:");
  seedDatabase(db);
});

afterEach(() => {
  db.close();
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
});
