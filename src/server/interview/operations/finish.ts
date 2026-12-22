import { randomUUID } from "node:crypto";
import { evaluateInterview } from "@/server/ai/evaluator";
import type { AppDatabase } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { AppError } from "@/server/errors";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { releaseRealtimeVoiceSessionForInterview } from "@/server/speech/realtime-sessions";
import {
  findReportBySessionId,
  insertReport,
} from "@/server/repositories/report-repository";
import {
  claimFinishProcessing,
  commitFinishedSession,
  findSessionById,
  listMessages,
  recoverStaleLocks,
  releaseFinishProcessing,
} from "@/server/repositories/session-repository";
import { elapsedMilliseconds } from "./mappers";

export async function finishInterview(db: AppDatabase, sessionId: string) {
  recoverStaleLocks(db);
  const existing = findReportBySessionId(db, sessionId);
  if (existing) {
    releaseRealtimeVoiceSessionForInterview(sessionId);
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
    const timedOut =
      elapsedMilliseconds(session) > session.durationMinutes * 60_000;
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
      materials: session.materials,
    });
    const completedAt = new Date().toISOString();
    const elapsedSeconds = Math.max(
      1,
      Math.floor(
        elapsedMilliseconds(session, Date.parse(completedAt)) / 1000,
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
    releaseRealtimeVoiceSessionForInterview(sessionId);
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
