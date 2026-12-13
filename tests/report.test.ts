import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { finishInterview } from "@/server/interview/operations/finish";
import { seedDatabase } from "@/server/seed";
import { listReports } from "@/server/repositories/report-repository";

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
    expect(report.completion.reason).toBe("manual");
    expect(report.questionReviews[0]?.sources.length).toBeGreaterThan(0);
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

  it("超过计划时长结束会在报告中标记 timeout", async () => {
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 5,
      focusAreas: [],
    });
    await submitAnswer(db, session.id, {
      content:
        "首先分析事件循环，微任务会在当前调用栈清空后执行，并用浏览器 Performance 面板验证是否存在长任务阻塞。",
      inputMode: "text",
      clientMessageId: "7ba708c0-45d1-42b7-86cb-a2c596c131fe",
    });
    db.prepare(
      "UPDATE interview_sessions SET started_at = ? WHERE id = ?",
    ).run("2020-01-01T00:00:00.000Z", session.id);

    const report = await finishInterview(db, session.id);
    expect(report.completion.reason).toBe("timeout");
  });

  it("旧版报告缺少 sources 和 completion 时仍可读取", async () => {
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
        "首先覆盖正常路径和异常输入，再检查权限、限流与兼容性，并结合日志验证缺陷影响。",
      inputMode: "text",
      clientMessageId: "cdaa5167-96c0-4877-84cb-45a05f7d54b8",
    });
    const report = await finishInterview(db, session.id);
    const legacy = JSON.parse(JSON.stringify(report)) as Record<string, unknown>;
    delete legacy.completion;
    legacy.questionReviews = (
      legacy.questionReviews as Record<string, unknown>[]
    ).map((review) => {
      const copy = { ...review };
      delete copy.sources;
      return copy;
    });
    db.prepare(
      "UPDATE interview_reports SET report_json = ? WHERE session_id = ?",
    ).run(JSON.stringify(legacy), session.id);

    const reports = listReports(db);
    expect(reports).toHaveLength(1);
    expect(reports[0].completion.reason).toBe("manual");
    expect(reports[0].questionReviews[0].sources).toEqual([]);
  });
});
