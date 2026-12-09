import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import {
  createInterview,
  finishInterview,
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

describe("面试报告", () => {
  it("生成五维报告并持久化逐题复盘", async () => {
    const session = createInterview(db, {
      roleSlug: "qa-engineer",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    await submitAnswer(db, session.id, {
      content:
        "首先我会区分正常路径、边界值和异常输入，然后补充权限和兼容性场景，最后用缺陷影响评估风险。例如登录接口会验证错误提示、限流和注入风险。",
      inputMode: "voice",
      clientMessageId: "805adbb4-196e-40d8-835c-1a629a75db29",
    });

    const report = await finishInterview(db, session.id);
    expect(report.dimensions).toHaveLength(5);
    expect(report.questionReviews.length).toBeGreaterThan(0);
    expect(report.overallScore).toBeGreaterThan(0);
    expect(report.provider).toBe("mock");
  });

  it("并发结束请求只生成一份报告", async () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    await submitAnswer(db, session.id, {
      content:
        "首先会确认事务是否经过 Spring 代理，然后检查方法可见性、异常回滚规则和传播行为，并结合日志确认是否真正提交。",
      inputMode: "text",
      clientMessageId: "4f56a423-0c21-4984-9ccb-61249dd097d5",
    });

    const results = await Promise.allSettled([
      finishInterview(db, session.id),
      finishInterview(db, session.id),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const count = db
      .prepare(
        "SELECT COUNT(*) AS count FROM interview_reports WHERE session_id = ?",
      )
      .get(session.id) as { count: number };
    expect(count.count).toBe(1);
  });
});
