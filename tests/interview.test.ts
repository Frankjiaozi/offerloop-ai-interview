import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import {
  createInterview,
  getInterview,
  submitAnswer,
} from "@/server/interview/service";
import { seedDatabase } from "@/server/seed";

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
});
