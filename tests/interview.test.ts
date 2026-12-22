import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CandidateMaterial } from "@/contracts/knowledge";
import type { InterviewReport, ReportCompletion } from "@/contracts/report";
import type {
  InterviewerReplyDecision,
  ReplyContext,
} from "@/server/ai/coach";
import { createDatabase } from "@/server/db/client";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { finishInterview } from "@/server/interview/operations/finish";
import { setInterviewPaused } from "@/server/interview/operations/pause";
import { getInterview } from "@/server/interview/operations/queries";
import {
  InterviewPlanSchema,
  StoredMaterialsSchema,
  normalizeStoredMaterials,
} from "@/server/interview/types";
import { seedDatabase } from "@/server/seed";
import { recoverStaleLocks } from "@/server/repositories/session-repository";

type CoachInput = ReplyContext & { materials?: CandidateMaterial[] };
type EvaluatorInput = {
  sessionId: string;
  roleName: string;
  completion: ReportCompletion;
  materials?: CandidateMaterial[];
};

const aiMock = vi.hoisted(() => ({
  coachCalls: [] as CoachInput[],
  evaluatorCalls: [] as EvaluatorInput[],
  coachHandler: null as
    | null
    | ((
        context: CoachInput,
      ) => InterviewerReplyDecision | Promise<InterviewerReplyDecision>),
  evaluatorHandler: null as
    | null
    | ((args: EvaluatorInput) => InterviewReport | Promise<InterviewReport>),
}));
const releaseVoiceSessionMock = vi.hoisted(() => vi.fn());

vi.mock("@/server/speech/realtime-sessions", () => ({
  releaseRealtimeVoiceSessionForInterview: releaseVoiceSessionMock,
}));

// 模拟 C 维护的 AI 服务导出：默认透传真实实现（保持原有用例行为不变），
// 新增用例里通过 handler 注入纯内存 mock，全程离线、不依赖模型密钥。
vi.mock("@/server/ai/coach", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai/coach")>();
  return {
    ...actual,
    generateInterviewerReply: async (
      context: Parameters<typeof actual.generateInterviewerReply>[0],
    ) => {
      aiMock.coachCalls.push(context);
      if (aiMock.coachHandler) {
        return aiMock.coachHandler(context);
      }
      return actual.generateInterviewerReply(context);
    },
  };
});

vi.mock("@/server/ai/evaluator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai/evaluator")>();
  return {
    ...actual,
    evaluateInterview: async (
      args: Parameters<typeof actual.evaluateInterview>[0],
    ) => {
      aiMock.evaluatorCalls.push(args);
      if (aiMock.evaluatorHandler) {
        return aiMock.evaluatorHandler(args);
      }
      return actual.evaluateInterview(args);
    },
  };
});

function buildMockReport(args: EvaluatorInput): InterviewReport {
  return {
    id: "mock-report-b4",
    sessionId: args.sessionId,
    roleName: args.roleName,
    overallScore: 80,
    level: "表现良好",
    summary: "模拟评分报告：回答结构清晰，岗位知识具备基础深度。",
    dimensions: [
      {
        key: "technical",
        label: "技术正确性",
        score: 82,
        feedback: "模拟反馈：技术要点正确。",
      },
      {
        key: "depth",
        label: "知识深度",
        score: 78,
        feedback: "模拟反馈：可补充底层原理。",
      },
      {
        key: "logic",
        label: "逻辑严谨性",
        score: 80,
        feedback: "模拟反馈：结构较清晰。",
      },
      {
        key: "communication",
        label: "表达沟通",
        score: 81,
        feedback: "模拟反馈：表达简洁。",
      },
      {
        key: "roleFit",
        label: "岗位匹配度",
        score: 79,
        feedback: "模拟反馈：与岗位要求较匹配。",
      },
    ],
    strengths: ["模拟优势：回答切中问题。"],
    improvements: ["模拟改进：补充量化证据。"],
    actionPlan: ["模拟计划：复述核心机制。"],
    questionReviews: [],
    generatedAt: new Date().toISOString(),
    provider: "mock",
    completion: args.completion,
  };
}

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  process.env.LLM_PROVIDER = "mock";
  // 固定随机种子，消除 chooseQuestions 内部 shuffle 带来的随机抖动，
  // 使选题结果在每次运行时保持稳定，同时保留选题的完整真实逻辑。
  vi.spyOn(Math, "random").mockReturnValue(0);
  db = createDatabase(":memory:");
  seedDatabase(db);
  releaseVoiceSessionMock.mockClear();
  aiMock.coachHandler = (context) => {
    if (context.allowedActions.includes("follow_up")) {
      return {
        action: "follow_up",
        reply: "请再具体说明这个判断的依据？",
        assessment: "还需要补充判断依据。",
        unresolvedPoints: ["判断依据"],
      };
    }
    if (context.allowedActions.includes("next_question")) {
      return {
        action: "next_question",
        reply: `明白，这一点先记下来。${context.nextQuestion?.prompt ?? ""}`,
        assessment: "不能再追问，进入下一题。",
        unresolvedPoints: ["判断依据仍不充分"],
      };
    }
    return {
      action: "finish",
      reply: "本次面试到这里，可以查看能力报告。",
      assessment: "面试结束。",
      unresolvedPoints: [],
    };
  };
});

afterEach(() => {
  db.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  aiMock.coachCalls.length = 0;
  aiMock.evaluatorCalls.length = 0;
  aiMock.coachHandler = null;
  aiMock.evaluatorHandler = null;
});

describe("多轮面试状态机", () => {
  it("暂停面试会冻结作答计时，恢复后从剩余时间继续", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T10:00:00.000Z"));
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 5,
      focusAreas: [],
    });
    const originalDeadline = Date.parse(session.deadlineAt);

    vi.advanceTimersByTime(30_000);
    const paused = setInterviewPaused(db, session.id, { paused: true });
    expect(paused.pausedAt).not.toBeNull();

    vi.advanceTimersByTime(10 * 60_000);
    const whilePaused = getInterview(db, session.id);
    expect(whilePaused.elapsedSeconds).toBe(30);
    expect(whilePaused.pausedDurationMs).toBe(0);
    expect(Date.parse(whilePaused.deadlineAt)).toBe(originalDeadline);
    await expect(
      submitAnswer(db, session.id, {
        content: "暂停期间不应接受回答",
        inputMode: "text",
        clientMessageId: "f80c88d3-e777-405b-af1a-6c8d325b810f",
      }),
    ).rejects.toMatchObject({ code: "SESSION_PAUSED" });

    const resumed = setInterviewPaused(db, session.id, { paused: false });
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.pausedDurationMs).toBeGreaterThan(0);
    vi.advanceTimersByTime(30_000);
    expect(getInterview(db, session.id).elapsedSeconds).toBe(60);
    expect(Date.parse(resumed.deadlineAt)).toBe(
      originalDeadline + 10 * 60_000,
    );
  });

  it("暂停中结束面试会清除 pausedAt，且幂等的暂停/恢复接口保持终态", async () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    await submitAnswer(db, session.id, {
      content: "第一次回答，先说明核心判断。",
      inputMode: "text",
      clientMessageId: "b2813ed4-f412-4c6e-86d7-9b8a787a6472",
    });
    setInterviewPaused(db, session.id, { paused: true });
    setInterviewPaused(db, session.id, { paused: true });

    await finishInterview(db, session.id);
    const completed = getInterview(db, session.id);
    expect(completed.status).toBe("completed");
    expect(completed.pausedAt).toBeNull();
    expect(() =>
      setInterviewPaused(db, session.id, { paused: false }),
    ).toThrow("面试已经结束");
  });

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

  it("模型选择追问时重复提交同一 clientMessageId 不会重复写入", async () => {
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

  it("简短但模型判断充分的回答会直接进入下一题，不按字数强制追问", async () => {
    aiMock.coachHandler = (context) => ({
      action: "next_question",
      reply: `明白。${context.nextQuestion?.prompt ?? ""}`,
      assessment: "回答简短但已经给出关键判断。",
      unresolvedPoints: [],
    });
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });

    const answer = await submitAnswer(db, session.id, {
      content: "宏任务先进任务队列。",
      inputMode: "text",
      clientMessageId: "380d7273-4ce2-4181-b78a-87ef551e2c26",
    });

    expect(answer.usedFollowUp).toBe(false);
    expect(answer.currentQuestionIndex).toBe(1);
    expect(answer.interviewerMessage.isFollowUp).toBe(false);
    expect(answer.interviewerMessage.content).toContain(
      answer.nextQuestion?.prompt ?? "",
    );
    expect(answer.interviewerMessage.content).not.toContain("下一题：");
  });

  it("模型最多连续追问两次，第三次必须进入下一题且能拿到完整线程", async () => {
    aiMock.coachHandler = (context) => {
      if (context.followUpCount === 0) {
        return {
          action: "follow_up",
          reply: "你提到的队列是宏任务队列还是微任务队列？",
          assessment: "任务类型还不明确。",
          unresolvedPoints: ["任务类型"],
        };
      }
      if (context.followUpCount === 1) {
        return {
          action: "follow_up",
          reply: "微任务会在哪些检查点之间清空？",
          assessment: "清空时机还不明确。",
          unresolvedPoints: ["微任务清空时机"],
        };
      }
      return {
        action: "next_question",
        reply: `这一点先记录下来。${context.nextQuestion?.prompt ?? ""}`,
        assessment: "已达到追问上限，进入下一题。",
        unresolvedPoints: ["微任务清空时机"],
      };
    };
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });

    const first = await submitAnswer(db, session.id, {
      content: "先执行任务队列里的任务。",
      inputMode: "text",
      clientMessageId: "7ddc5900-0f80-4551-b35d-b1582d1c1857",
    });
    const second = await submitAnswer(db, session.id, {
      content: "然后检查微任务。",
      inputMode: "text",
      clientMessageId: "190f542c-4c80-4e2e-87c9-a84069524ef8",
    });
    const third = await submitAnswer(db, session.id, {
      content: "每次宏任务结束后清空。",
      inputMode: "text",
      clientMessageId: "00e9d133-8f71-45f0-b70e-1af7e22031b3",
    });

    expect(first.usedFollowUp).toBe(true);
    expect(second.usedFollowUp).toBe(true);
    expect(third.usedFollowUp).toBe(false);
    expect(third.currentQuestionIndex).toBe(1);
    expect(third.interviewerMessage.content).toContain(
      third.nextQuestion?.prompt ?? "",
    );
    expect(aiMock.coachCalls).toHaveLength(3);
    expect(aiMock.coachCalls[2]).toMatchObject({
      followUpCount: 2,
      maxFollowUps: 2,
      allowedActions: ["next_question"],
    });
    expect(aiMock.coachCalls[2].thread.map((message) => message.content)).toEqual(
      expect.arrayContaining([
        "先执行任务队列里的任务。",
        "你提到的队列是宏任务队列还是微任务队列？",
        "然后检查微任务。",
        "微任务会在哪些检查点之间清空？",
        "每次宏任务结束后清空。",
      ]),
    );

    const row = db
      .prepare("SELECT plan_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { plan_json: string };
    const storedPlan = InterviewPlanSchema.parse(JSON.parse(row.plan_json));
    expect(storedPlan[0].followUpCount).toBe(2);
    expect(storedPlan[0].followUpAsked).toBe(true);
    const messages = getInterview(db, session.id).messages ?? [];
    expect(
      messages
        .filter((message) => message.role === "candidate")
        .map((message) => message.isFollowUp),
    ).toEqual([false, true, true]);
    expect(
      messages
        .filter((message) => message.role === "interviewer")
        .map((message) => message.isFollowUp),
    ).toEqual([false, true, true, false]);
  });

  it("达到追问上限后拒绝越界动作并可原地重试同一回答", async () => {
    aiMock.coachHandler = () => ({
      action: "follow_up",
      reply: "还能继续追问吗？",
      assessment: "仍然存在缺口。",
      unresolvedPoints: ["边界条件"],
    });
    const session = createInterview(db, {
      roleSlug: "web-frontend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    await submitAnswer(db, session.id, {
      content: "第一次回答。",
      inputMode: "text",
      clientMessageId: "1f5f9168-a254-4c87-b383-c9decf8616cf",
    });
    await submitAnswer(db, session.id, {
      content: "第二次回答。",
      inputMode: "text",
      clientMessageId: "2733e4d2-6bf3-44f3-9274-7ddae146f4d1",
    });
    const retryId = "462c0d94-37c9-4302-ae59-0a7571ac2938";
    await expect(
      submitAnswer(db, session.id, {
        content: "第三次回答。",
        inputMode: "text",
        clientMessageId: retryId,
      }),
    ).rejects.toThrow("面试官动作超出当前允许范围");
    const candidateBeforeRetry = getInterview(
      db,
      session.id,
    ).messages?.find((message) => message.clientMessageId === retryId);

    aiMock.coachHandler = (context) => ({
      action: "next_question",
      reply: `这一点先记下。${context.nextQuestion?.prompt ?? ""}`,
      assessment: "已达到追问上限，进入下一题。",
      unresolvedPoints: ["边界条件"],
    });
    const retried = await submitAnswer(db, session.id, {
      content: "第三次回答。",
      inputMode: "text",
      clientMessageId: retryId,
    });
    expect(retried.currentQuestionIndex).toBe(1);
    expect(retried.candidateMessage.id).toBe(candidateBeforeRetry?.id);
    expect(
      getInterview(db, session.id).messages?.filter(
        (message) => message.role === "candidate",
      ),
    ).toHaveLength(3);
  });

  it("旧 plan 没有 followUpCount 时按 followUpAsked 兼容为一轮追问", async () => {
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    const row = db
      .prepare("SELECT plan_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { plan_json: string };
    const legacyPlan = JSON.parse(row.plan_json) as Array<{
      followUpCount?: number;
      followUpAsked: boolean;
    }>;
    legacyPlan[0].followUpAsked = true;
    delete legacyPlan[0].followUpCount;
    db.prepare(
      "UPDATE interview_sessions SET plan_json = ? WHERE id = ?",
    ).run(JSON.stringify(legacyPlan), session.id);

    const answer = await submitAnswer(db, session.id, {
      content: "继续补充这个方案在并发下如何保证顺序。",
      inputMode: "text",
      clientMessageId: "4b573f5a-8a76-47e9-bb41-a969835c3055",
    });

    expect(answer.candidateMessage.isFollowUp).toBe(true);
    expect(aiMock.coachCalls[0]).toMatchObject({
      followUpCount: 1,
      maxFollowUps: 2,
    });
    const stored = db
      .prepare("SELECT plan_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { plan_json: string };
    expect(InterviewPlanSchema.parse(JSON.parse(stored.plan_json))[0].followUpCount).toBe(
      2,
    );
  });

  it("同一回合仍在处理中时拒绝并发重试，避免生成两份回答", async () => {
    let releaseReply: () => void = () => undefined;
    const replyGate = new Promise<void>((resolve) => {
      releaseReply = resolve;
    });
    aiMock.coachHandler = async () => {
      await replyGate;
      return {
        action: "follow_up",
        reply: "请继续补充你的判断依据？",
        assessment: "还需要补充判断依据。",
        unresolvedPoints: ["判断依据"],
      };
    };
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
    });
    const clientMessageId = "dd5a7344-ec25-4b28-9c1e-e3e4c514cc54";
    const first = submitAnswer(db, session.id, {
      content: "我会先定位重复消费发生在哪个确认边界。",
      inputMode: "voice",
      clientMessageId,
    });
    await vi.waitFor(() => expect(aiMock.coachCalls).toHaveLength(1));

    await expect(
      submitAnswer(db, session.id, {
        content: "我会先定位重复消费发生在哪个确认边界。",
        inputMode: "voice",
        clientMessageId,
      }),
    ).rejects.toMatchObject({ code: "SESSION_BUSY", status: 409 });

    releaseReply();
    await first;
    expect(
      getInterview(db, session.id).messages?.filter(
        (message) => message.role === "candidate",
      ),
    ).toHaveLength(1);
    expect(aiMock.coachCalls).toHaveLength(1);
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
    expect(releaseVoiceSessionMock).toHaveBeenCalledWith(session.id);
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

  it("传入材料时落库结构完整，追问与评分均向 C 透传归一后的 materials", async () => {
    aiMock.coachHandler = () => ({
      action: "follow_up",
      reply: "请结合项目说明优化后的量化指标？",
      assessment: "还缺少项目量化证据。",
      unresolvedPoints: ["量化指标"],
    });
    aiMock.evaluatorHandler = (args) => buildMockReport(args);

    const resumeContent =
      "三年 Java 后端开发经验，负责订单系统的重构与性能优化。";
    const session = createInterview(db, {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 3,
      durationMinutes: 20,
      focusAreas: [],
      // 前端提交格式：只有 kind / title / content，不含 id、summary。
      materials: [
        {
          kind: "resume",
          title: "我的简历",
          content: resumeContent,
        },
        {
          kind: "jd",
          title: "Java 后端 JD",
          content: "熟悉 Spring Boot、MySQL 与分布式事务。",
        },
      ],
    });

    // 1. 落库结构完整：服务端生成 id（randomUUID）与 summary（prepareMaterial）。
    const row = db
      .prepare("SELECT materials_json FROM interview_sessions WHERE id = ?")
      .get(session.id) as { materials_json: string };
    const parsedStored = StoredMaterialsSchema.parse(
      JSON.parse(row.materials_json),
    );
    expect(parsedStored).toHaveLength(2);
    expect(parsedStored[0]).toMatchObject({
      kind: "resume",
      title: "我的简历",
      content: resumeContent,
    });
    expect(parsedStored[1]).toMatchObject({
      kind: "jd",
      title: "Java 后端 JD",
    });
    for (const material of parsedStored) {
      expect(material.id.length).toBeGreaterThan(0);
      expect(typeof material.summary).toBe("string");
      expect((material.summary ?? "").trim().length).toBeGreaterThan(0);
    }

    // 读取归一后的会话材料，作为 C 服务入参的比对基准。
    const normalized = normalizeStoredMaterials(parsedStored);

    // 2. 追问链路：answer.ts 调用 coach 时透传归一后的材料。
    const answer = await submitAnswer(db, session.id, {
      content: "因为动态数组随机访问更快。",
      inputMode: "text",
      clientMessageId: "b4a1c0de-1111-4222-8333-444455556666",
    });
    expect(answer.usedFollowUp).toBe(true);
    expect(aiMock.coachCalls).toHaveLength(1);
    expect(aiMock.coachCalls[0].materials).toBeDefined();
    expect(aiMock.coachCalls[0].materials).toEqual(normalized);

    // 3. 评分链路：finish.ts 调用 evaluator 时同样透传归一后的材料。
    const report = await finishInterview(db, session.id);
    expect(report.sessionId).toBe(session.id);
    expect(report.overallScore).toBe(80);
    expect(aiMock.evaluatorCalls).toHaveLength(1);
    expect(aiMock.evaluatorCalls[0].materials).toBeDefined();
    expect(aiMock.evaluatorCalls[0].materials).toEqual(normalized);
    expect(getInterview(db, session.id).status).toBe("completed");
  });

  it("不传材料时完整流程回归：C 收到空材料且生成报告无异常", async () => {
    aiMock.coachHandler = () => ({
      action: "follow_up",
      reply: "请补充判断依据与极端情况？",
      assessment: "还缺少边界条件说明。",
      unresolvedPoints: ["极端情况"],
    });
    aiMock.evaluatorHandler = (args) => buildMockReport(args);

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
    expect(session.currentQuestion).not.toBeNull();
    expect(session.questionCount).toBe(3);

    const answer = await submitAnswer(db, session.id, {
      content: "因为动态数组随机访问更快。",
      inputMode: "text",
      clientMessageId: "b4a1c0de-1111-4222-8333-444455556667",
    });
    expect(answer.usedFollowUp).toBe(true);
    expect(answer.interviewerMessage.content.length).toBeGreaterThan(0);
    expect(aiMock.coachCalls).toHaveLength(1);
    expect(aiMock.coachCalls[0].materials).toEqual([]);

    const report = await finishInterview(db, session.id);
    expect(report.sessionId).toBe(session.id);
    expect(report.overallScore).toBe(80);
    expect(report.questionReviews).toEqual([]);
    expect(aiMock.evaluatorCalls).toHaveLength(1);
    expect(aiMock.evaluatorCalls[0].materials).toEqual([]);

    const finished = getInterview(db, session.id);
    expect(finished.status).toBe("completed");
    expect(
      finished.messages?.filter((message) => message.role === "candidate"),
    ).toHaveLength(1);
  });
});
