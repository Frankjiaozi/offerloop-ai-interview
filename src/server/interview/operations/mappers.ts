import type { InterviewMessage, InterviewSession } from "@/contracts/interview";
import type { PlanItem, StoredSession } from "../types";

function currentQuestion(session: StoredSession) {
  return session.plan[session.currentQuestionIndex]?.question ?? null;
}

export function elapsedMilliseconds(
  session: StoredSession,
  now = Date.now(),
) {
  if (session.status !== "in_progress") {
    return session.elapsedSeconds * 1000;
  }
  const effectiveNow = session.pausedAt
    ? Date.parse(session.pausedAt)
    : now;
  return Math.max(
    0,
    effectiveNow -
      Date.parse(session.startedAt) -
      (session.pausedDurationMs ?? 0),
  );
}

export function deadlineAt(session: StoredSession) {
  return new Date(
    Date.parse(session.startedAt) +
      session.durationMinutes * 60_000 +
      (session.pausedDurationMs ?? 0),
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
    elapsedSeconds:
      session.status === "in_progress"
        ? Math.floor(elapsedMilliseconds(session) / 1000)
        : session.elapsedSeconds,
    overallScore: session.overallScore,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    pausedAt: session.pausedAt ?? null,
    pausedDurationMs: session.pausedDurationMs ?? 0,
    currentQuestion: currentQuestion(session),
    deadlineAt: deadlineAt(session),
    ...(messages ? { messages } : {}),
  };
}

export function openingMessage(session: StoredSession, item: PlanItem) {
  const greeting =
    session.interviewerTone === "supportive"
      ? "你好，我会根据你的回答逐步深入，放轻松，尽量把思路说出来。"
      : session.interviewerTone === "challenging"
        ? "你好，今天会重点验证你的技术判断和证据。回答不需要面面俱到，但要说明为什么。"
        : "你好，我们开始今天的模拟面试。请先给结论，再说明原因和取舍。";
  return `${greeting} 第一题：${item.question.prompt}`;
}
