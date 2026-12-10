import { randomUUID } from "node:crypto";
import {
  type CreateInterviewRequest,
  type InterviewMessage,
  type InterviewSession,
  type Question,
  type SubmitAnswerResponse,
} from "@/contracts";
import { generateInterviewerReply } from "@/server/ai/coach";
import { evaluateInterview } from "@/server/ai/evaluator";
import type { AppDatabase } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { AppError } from "@/server/errors";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { findRoleBySlug } from "@/server/repositories/role-repository";
import { listQuestionsForRole } from "@/server/repositories/question-repository";
import {
  findReportBySessionId,
  insertReport,
} from "@/server/repositories/report-repository";
import {
  claimAnswerProcessing,
  claimFinishProcessing,
  commitAnswerProcessing,
  commitFinishedSession,
  createSessionRecord,
  findMessageByClientId,
  findSessionById,
  insertMessage,
  listMessages,
  listSessions,
  nextMessageSequence,
  recoverStaleLocks,
  releaseAnswerProcessing,
  releaseFinishProcessing,
} from "@/server/repositories/session-repository";
import type {
  InterviewPlan,
  PlanItem,
  StoredSession,
} from "./types";

const difficultyRank = {
  junior: 0,
  mid: 1,
  senior: 2,
} as const;

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function chooseQuestions(
  questions: Question[],
  request: ReturnType<typeof normalizeCreateRequest>,
) {
  const focus = request.focusAreas.map((area) => area.toLowerCase());
  const buckets = new Map<number, Question[]>();
  for (const question of questions) {
    const searchable =
      `${question.prompt}${question.intent}${question.referencePoints.join("")}`
        .toLowerCase();
    const focusMatches = focus.filter((area) => searchable.includes(area)).length;
    const rank =
      Math.min(focusMatches, 2) * 4 +
      (question.difficulty === request.difficulty
        ? 2
        : difficultyRank[question.difficulty]);
    const bucket = buckets.get(rank) ?? [];
    bucket.push(question);
    buckets.set(rank, bucket);
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => right - left)
    .flatMap(([, bucket]) => shuffled(bucket))
    .slice(0, request.questionCount);
}

function normalizeCreateRequest(input: CreateInterviewRequest) {
  return {
    roleSlug: input.roleSlug,
    difficulty: input.difficulty ?? "mid",
    mode: input.mode ?? "practice",
    questionCount: input.questionCount ?? 5,
    durationMinutes: input.durationMinutes ?? 30,
    focusAreas: input.focusAreas ?? [],
  } as const;
}

function toneFor(
  mode: "practice" | "stress",
  difficulty: "junior" | "mid" | "senior",
) {
  if (mode === "stress" || difficulty === "senior") {
    return "challenging" as const;
  }
  if (difficulty === "junior") {
    return "supportive" as const;
  }
  return "neutral" as const;
}

function currentQuestion(session: StoredSession) {
  return session.plan[session.currentQuestionIndex]?.question ?? null;
}

function deadlineAt(session: StoredSession) {
  return new Date(
    Date.parse(session.startedAt) + session.durationMinutes * 60_000,
  ).toISOString();
}

export function toPublicSession(
  session: StoredSession,
  messages?: InterviewMessage[],
): InterviewSession {
  return {
    id: session.id,
    roleId: session.roleId,
    roleName: session.roleName,
    roleSlug: session.roleSlug,
    title: session.title,
    mode: session.mode,
    status: session.status,
    difficulty: session.difficulty,
    interviewerTone: session.interviewerTone,
    questionCount: session.questionCount,
    currentQuestionIndex: session.currentQuestionIndex,
    durationMinutes: session.durationMinutes,
    elapsedSeconds: session.elapsedSeconds,
    overallScore: session.overallScore,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    currentQuestion: currentQuestion(session),
    deadlineAt: deadlineAt(session),
    ...(messages ? { messages } : {}),
  };
}

function openingMessage(session: StoredSession, item: PlanItem) {
  const greeting =
    session.interviewerTone === "supportive"
      ? "你好，我会根据你的回答逐步深入，放轻松，尽量把思路说出来。"
      : session.interviewerTone === "challenging"
        ? "你好，今天会重点验证你的技术判断和证据。回答不需要面面俱到，但要说明为什么。"
        : "你好，我们开始今天的模拟面试。请先给结论，再说明原因和取舍。";
  return `${greeting} 第一题：${item.question.prompt}`;
}

export function createInterview(
  db: AppDatabase,
  input: CreateInterviewRequest,
) {
  const request = normalizeCreateRequest(input);
  const role = findRoleBySlug(db, request.roleSlug);
  if (!role) {
    throw new AppError("ROLE_NOT_FOUND", "目标岗位不存在", 404);
  }
  const questions = listQuestionsForRole(db, role.id);
  if (questions.length < 3) {
    throw new AppError("QUESTION_BANK_INCOMPLETE", "岗位题库尚未准备完成", 503);
  }
  const selected = chooseQuestions(questions, request);
  const plan: InterviewPlan = selected.map((question) => {
    const snippets = retrieveKnowledge(
      db,
      role.id,
      `${question.prompt} ${question.referencePoints.join(" ")}`,
      2,
    );
    return {
      question,
      followUpAsked: false,
      sourceIds: snippets.map((snippet) => snippet.id),
      sources: snippets,
    };
  });
  const now = new Date().toISOString();
  const stored: StoredSession = {
    id: randomUUID(),
    roleId: role.id,
    roleName: role.name,
    roleSlug: role.slug,
    title:
      request.mode === "stress"
        ? `${role.shortName} · 压力面试`
        : `${role.shortName} · 专项练习`,
    mode: request.mode,
    status: "in_progress",
    difficulty: request.difficulty,
    interviewerTone: toneFor(request.mode, request.difficulty),
    questionCount: plan.length,
    currentQuestionIndex: 0,
    durationMinutes: request.durationMinutes,
    elapsedSeconds: 0,
    overallScore: null,
    plan,
    startedAt: now,
    completedAt: null,
    version: 0,
    processingClientMessageId: null,
    processingClaimedAt: null,
    finishingToken: null,
    finishingStartedAt: null,
  };

  transaction(db, () => {
    createSessionRecord(db, stored);
    insertMessage(db, {
      id: randomUUID(),
      sessionId: stored.id,
      role: "interviewer",
      content: openingMessage(stored, plan[0]),
      inputMode: null,
      questionId: plan[0].question.id,
      isFollowUp: false,
      sequenceNo: 1,
      clientMessageId: null,
      createdAt: now,
    });
  });

  return toPublicSession(stored, listMessages(db, stored.id));
}

export function getInterview(db: AppDatabase, sessionId: string) {
  recoverStaleLocks(db);
  const session = findSessionById(db, sessionId);
  if (!session) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }
  return toPublicSession(session, listMessages(db, sessionId));
}

export function listInterviews(db: AppDatabase, limit = 10) {
  return listSessions(db, limit).map((session) => toPublicSession(session));
}

function shouldAskFollowUp(answer: string, question: Question) {
  if (question.followUps.length === 0) {
    return false;
  }
  const hasEvidence = /例如|项目|线上|数据|结果|指标|因为|验证/.test(answer);
  return answer.length < 110 || (!hasEvidence && answer.length < 220);
}

function duplicateAnswerResponse(
  db: AppDatabase,
  candidate: InterviewMessage,
  interviewer: InterviewMessage,
): SubmitAnswerResponse {
  const session = findSessionById(db, candidate.sessionId);
  if (!session) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }
  const nextQuestion =
    session.plan[session.currentQuestionIndex]?.question ?? null;
  return {
    candidateMessage: candidate,
    interviewerMessage: interviewer,
    currentQuestionIndex: session.currentQuestionIndex,
    isComplete: session.currentQuestionIndex >= session.questionCount,
    progress: Math.min(
      1,
      session.currentQuestionIndex / Math.max(session.questionCount, 1),
    ),
    usedFollowUp: interviewer.isFollowUp,
    nextQuestion,
  };
}

export async function submitAnswer(
  db: AppDatabase,
  sessionId: string,
  input: {
    content: string;
    inputMode: "text" | "voice";
    clientMessageId: string;
  },
): Promise<SubmitAnswerResponse> {
  recoverStaleLocks(db);
  let session = findSessionById(db, sessionId);
  if (!session) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }
  let candidateMessage = findMessageByClientId(
    db,
    sessionId,
    input.clientMessageId,
  );
  if (candidateMessage) {
    const reply = listMessages(db, sessionId).find(
      (message) =>
        message.role === "interviewer" &&
        message.sequenceNo === candidateMessage!.sequenceNo + 1,
    );
    if (reply) {
      return duplicateAnswerResponse(db, candidateMessage, reply);
    }
  }

  if (session.status !== "in_progress") {
    throw new AppError("SESSION_FINISHED", "面试已经结束", 409);
  }
  if (
    session.finishingToken ||
    (session.processingClientMessageId &&
      session.processingClientMessageId !== input.clientMessageId)
  ) {
    throw new AppError(
      "SESSION_BUSY",
      "上一条回答或报告仍在处理中，请稍后重试",
      409,
    );
  }
  if (!candidateMessage && Date.now() > Date.parse(deadlineAt(session))) {
    throw new AppError(
      "SESSION_TIME_EXPIRED",
      "本次面试时间已到，请生成能力报告",
      409,
    );
  }

  let claimedVersion =
    session.processingClientMessageId === input.clientMessageId
      ? session.version
      : session.version + 1;
  if (!candidateMessage) {
    transaction(db, () => {
      session = findSessionById(db, sessionId);
      if (!session || session.status !== "in_progress") {
        throw new AppError("SESSION_FINISHED", "面试已经结束", 409);
      }
      candidateMessage = findMessageByClientId(
        db,
        sessionId,
        input.clientMessageId,
      );
      if (candidateMessage) {
        return;
      }
      const currentItem = session.plan[session.currentQuestionIndex];
      if (!currentItem) {
        throw new AppError("NO_ACTIVE_QUESTION", "当前没有待回答的问题", 409);
      }
      const claimed = claimAnswerProcessing(db, {
        sessionId,
        expectedVersion: session.version,
        clientMessageId: input.clientMessageId,
        claimedAt: new Date().toISOString(),
      });
      if (!claimed) {
        throw new AppError(
          "SESSION_BUSY",
          "面试状态已变化，请刷新后重试",
          409,
        );
      }
      claimedVersion = session.version + 1;
      candidateMessage = {
        id: randomUUID(),
        sessionId,
        role: "candidate",
        content: input.content,
        inputMode: input.inputMode,
        questionId: currentItem.question.id,
        isFollowUp: currentItem.followUpAsked,
        sequenceNo: nextMessageSequence(db, sessionId),
        clientMessageId: input.clientMessageId,
        createdAt: new Date().toISOString(),
      };
      insertMessage(db, candidateMessage);
    });
  } else if (!session.processingClientMessageId) {
    transaction(db, () => {
      session = findSessionById(db, sessionId);
      if (!session) {
        throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
      }
      const claimed = claimAnswerProcessing(db, {
        sessionId,
        expectedVersion: session.version,
        clientMessageId: input.clientMessageId,
        claimedAt: new Date().toISOString(),
      });
      if (!claimed) {
        throw new AppError(
          "SESSION_BUSY",
          "面试状态已变化，请刷新后重试",
          409,
        );
      }
      claimedVersion = session.version + 1;
    });
  }

  session = findSessionById(db, sessionId);
  if (!session || !candidateMessage) {
    throw new AppError("ANSWER_WRITE_FAILED", "回答保存失败", 500);
  }
  if (session.processingClientMessageId === input.clientMessageId) {
    claimedVersion = session.version;
  }
  const activeSession = session;
  const activeCandidate = candidateMessage;
  const answerContent = activeCandidate.content;
  const currentItem = activeSession.plan[activeSession.currentQuestionIndex];
  if (!currentItem) {
    throw new AppError("NO_ACTIVE_QUESTION", "当前没有待回答的问题", 409);
  }

  const askFollowUp =
    !currentItem.followUpAsked &&
    shouldAskFollowUp(answerContent, currentItem.question);
  const nextIndex = askFollowUp
    ? activeSession.currentQuestionIndex
    : activeSession.currentQuestionIndex + 1;
  const isComplete = nextIndex >= activeSession.questionCount;
  const nextQuestion = isComplete
    ? null
    : activeSession.plan[nextIndex]?.question ?? null;
  const snippets = retrieveKnowledge(
    db,
    activeSession.roleId,
    `${currentItem.question.prompt} ${answerContent}`,
    3,
  );
  let reply: string;
  try {
    reply = await generateInterviewerReply({
      kind: askFollowUp ? "follow-up" : isComplete ? "complete" : "transition",
      roleName: activeSession.roleName,
      tone: activeSession.interviewerTone,
      question: currentItem.question,
      answer: answerContent,
      nextQuestion,
      snippets,
    });
  } catch (error) {
    releaseAnswerProcessing(db, {
      sessionId,
      clientMessageId: input.clientMessageId,
    });
    throw error;
  }
  if (!askFollowUp && !isComplete && nextQuestion) {
    reply = reply.trim().includes(nextQuestion.prompt)
      ? reply.trim()
      : `${reply.trim()}\n\n下一题：${nextQuestion.prompt}`;
  } else if (askFollowUp && !/[?？]/.test(reply)) {
    reply = `${reply.trim()} ${currentItem.question.followUps[0]}`;
  }

  const interviewerMessage: InterviewMessage = {
    id: randomUUID(),
    sessionId,
    role: "interviewer",
    content: reply,
    inputMode: null,
    questionId: isComplete
      ? currentItem.question.id
      : askFollowUp
        ? currentItem.question.id
        : activeSession.plan[nextIndex].question.id,
    isFollowUp: askFollowUp,
    sequenceNo: activeCandidate.sequenceNo + 1,
    clientMessageId: null,
    createdAt: new Date().toISOString(),
  };
  const nextPlan = activeSession.plan.map((item, index) =>
    index === activeSession.currentQuestionIndex
      ? { ...item, followUpAsked: askFollowUp }
      : item,
  );

  try {
    transaction(db, () => {
      const committed = commitAnswerProcessing(db, {
        sessionId,
        clientMessageId: input.clientMessageId,
        expectedVersion: claimedVersion,
        plan: nextPlan,
        currentQuestionIndex: nextIndex,
      });
      if (!committed) {
        throw new AppError(
          "SESSION_VERSION_CONFLICT",
          "面试状态已变化，请刷新后重试",
          409,
        );
      }
      insertMessage(db, interviewerMessage);
    });
  } catch (error) {
    releaseAnswerProcessing(db, {
      sessionId,
      clientMessageId: input.clientMessageId,
    });
    throw error;
  }

  const existingReply = listMessages(db, sessionId).find(
    (message) =>
      message.role === "interviewer" &&
      message.sequenceNo === activeCandidate.sequenceNo + 1,
  );
  if (!existingReply) {
    throw new AppError("ANSWER_WRITE_FAILED", "回答保存失败", 500);
  }
  const refreshed = findSessionById(db, sessionId);
  if (!refreshed) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }

  return {
    candidateMessage: activeCandidate,
    interviewerMessage: existingReply,
    currentQuestionIndex: refreshed.currentQuestionIndex,
    isComplete,
    progress: Math.min(
      1,
      refreshed.currentQuestionIndex / Math.max(refreshed.questionCount, 1),
    ),
    usedFollowUp: askFollowUp,
    nextQuestion:
      refreshed.plan[refreshed.currentQuestionIndex]?.question ?? null,
  };
}

export async function finishInterview(db: AppDatabase, sessionId: string) {
  recoverStaleLocks(db);
  const existing = findReportBySessionId(db, sessionId);
  if (existing) {
    return existing;
  }
  let session = findSessionById(db, sessionId);
  if (!session) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }
  if (session.status !== "in_progress") {
    throw new AppError("SESSION_FINISHED", "面试已经结束", 409);
  }
  if (session.processingClientMessageId || session.finishingToken) {
    throw new AppError(
      "SESSION_BUSY",
      "回答或报告仍在处理中，请稍后重试",
      409,
    );
  }

  const finishToken = randomUUID();
  let claimedVersion = 0;
  transaction(db, () => {
    session = findSessionById(db, sessionId);
    if (!session) {
      throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
    }
    const claimed = claimFinishProcessing(db, {
      sessionId,
      expectedVersion: session.version,
      token: finishToken,
      startedAt: new Date().toISOString(),
    });
    if (!claimed) {
      throw new AppError(
        "SESSION_BUSY",
        "面试状态已变化，请刷新后重试",
        409,
      );
    }
    claimedVersion = session.version + 1;
  });

  try {
    session = findSessionById(db, sessionId);
    if (!session) {
      throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
    }
    const messages = listMessages(db, sessionId);
    const answers = messages.filter((message) => message.role === "candidate");
    if (answers.length === 0) {
      throw new AppError(
        "NO_ANSWERS",
        "至少回答一个问题后才能生成报告",
        409,
      );
    }
    const query = answers.map((message) => message.content).join(" ");
    const snippets = retrieveKnowledge(db, session.roleId, query, 5);
    const allQuestionsAnswered =
      session.currentQuestionIndex >= session.questionCount;
    const timedOut = Date.now() > Date.parse(deadlineAt(session));
    const answeredQuestions = new Set(
      answers
        .map((answer) => answer.questionId)
        .filter((questionId): questionId is string => Boolean(questionId)),
    ).size;
    const report = await evaluateInterview({
      sessionId,
      roleName: session.roleName,
      messages,
      plan: session.plan,
      snippets,
      completion: {
        reason: timedOut
          ? "timeout"
          : allQuestionsAnswered
            ? "all_questions"
            : "manual",
        answeredQuestions,
        totalQuestions: session.questionCount,
      },
    });
    const completedAt = new Date().toISOString();
    const elapsedSeconds = Math.max(
      1,
      Math.floor(
        (Date.parse(completedAt) - Date.parse(session.startedAt)) / 1000,
      ),
    );

    transaction(db, () => {
      const raced = findReportBySessionId(db, sessionId);
      if (raced) {
        return;
      }
      const committed = commitFinishedSession(db, {
        sessionId,
        token: finishToken,
        expectedVersion: claimedVersion,
        score: report.overallScore,
        elapsedSeconds,
        completedAt,
      });
      if (!committed) {
        throw new AppError(
          "SESSION_VERSION_CONFLICT",
          "面试状态已变化，请刷新后重试",
          409,
        );
      }
      insertReport(db, report);
    });
    return findReportBySessionId(db, sessionId) ?? report;
  } catch (error) {
    if (!findReportBySessionId(db, sessionId)) {
      releaseFinishProcessing(db, sessionId, finishToken);
    }
    throw error;
  }
}

export function getInterviewReport(db: AppDatabase, sessionId: string) {
  const report = findReportBySessionId(db, sessionId);
  if (!report) {
    throw new AppError("REPORT_NOT_FOUND", "该面试尚未生成能力报告", 404);
  }
  return report;
}
