import { randomUUID } from "node:crypto";
import type {
  InterviewMessage,
  SubmitAnswerResponse,
} from "@/contracts/interview";
import {
  generateInterviewerReply,
  type InterviewerReplyDecision,
  type InterviewerReplyAction,
  type ReplyThreadMessage,
} from "@/server/ai/coach";
import type { AppDatabase } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { AppError } from "@/server/errors";
import { retrieveKnowledge } from "@/server/rag/retriever";
import {
  claimAnswerProcessing,
  commitAnswerProcessing,
  findMessageByClientId,
  findSessionById,
  insertMessage,
  listMessages,
  nextMessageSequence,
  recoverStaleLocks,
  releaseAnswerProcessing,
} from "@/server/repositories/session-repository";
import { deadlineAt, elapsedMilliseconds } from "./mappers";

const MAX_FOLLOW_UPS_PER_QUESTION = 2;

function followUpCountFor(item: {
  followUpCount?: number;
  followUpAsked: boolean;
}) {
  return item.followUpCount ?? (item.followUpAsked ? 1 : 0);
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
    if (session.processingClientMessageId === input.clientMessageId) {
      throw new AppError(
        "SESSION_BUSY",
        "该回答仍在处理中，请稍后使用同一回合重试",
        409,
      );
    }
  }

  if (session.status !== "in_progress") {
    throw new AppError("SESSION_FINISHED", "面试已经结束", 409);
  }
  if (session.pausedAt) {
    throw new AppError("SESSION_PAUSED", "面试已暂停，请继续面试后再提交", 409);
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
      if (session.pausedAt) {
        throw new AppError(
          "SESSION_PAUSED",
          "面试已暂停，请继续面试后再提交",
          409,
        );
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
        isFollowUp: followUpCountFor(currentItem) > 0,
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
  const currentItem = activeSession.plan[activeSession.currentQuestionIndex];
  if (!currentItem) {
    throw new AppError("NO_ACTIVE_QUESTION", "当前没有待回答的问题", 409);
  }

  const currentFollowUpCount = followUpCountFor(currentItem);
  const canFollowUp = currentFollowUpCount < MAX_FOLLOW_UPS_PER_QUESTION;
  const nextQuestion =
    activeSession.plan[activeSession.currentQuestionIndex + 1]?.question ??
    null;
  const allowedActions: InterviewerReplyAction[] = nextQuestion
    ? canFollowUp
      ? ["follow_up", "next_question"]
      : ["next_question"]
    : canFollowUp
      ? ["follow_up", "finish"]
      : ["finish"];
  const allMessages = listMessages(db, sessionId);
  const thread: ReplyThreadMessage[] = allMessages
    .filter(
      (message) =>
        message.questionId === currentItem.question.id &&
        (message.role === "candidate" || message.role === "interviewer"),
    )
    .map((message) => ({
      role: message.role as "interviewer" | "candidate",
      content: message.content,
      isFollowUp: message.isFollowUp,
    }));
  const candidateThread = thread
    .filter((message) => message.role === "candidate")
    .map((message) => message.content)
    .join("\n");
  const snippets = retrieveKnowledge(
    db,
    activeSession.roleId,
    `${currentItem.question.prompt} ${candidateThread}`,
    3,
  );
  let decision: InterviewerReplyDecision;
  try {
    decision = await generateInterviewerReply({
      roleName: activeSession.roleName,
      tone: activeSession.interviewerTone,
      question: currentItem.question,
      thread,
      nextQuestion,
      followUpCount: currentFollowUpCount,
      maxFollowUps: MAX_FOLLOW_UPS_PER_QUESTION,
      allowedActions,
      remainingSeconds: Math.max(
        0,
        Math.round(
          activeSession.durationMinutes * 60 -
            elapsedMilliseconds(activeSession) / 1000,
        ),
      ),
      snippets,
      materials: activeSession.materials,
    });
  } catch (error) {
    releaseAnswerProcessing(db, {
      sessionId,
      clientMessageId: input.clientMessageId,
    });
    throw error;
  }
  if (!allowedActions.includes(decision.action)) {
    releaseAnswerProcessing(db, {
      sessionId,
      clientMessageId: input.clientMessageId,
    });
    throw new AppError(
      "INTERVIEWER_ACTION_NOT_ALLOWED",
      "面试官动作超出当前允许范围，请重试提交",
      500,
    );
  }

  const askFollowUp = decision.action === "follow_up";
  const nextIndex = askFollowUp
    ? activeSession.currentQuestionIndex
    : activeSession.currentQuestionIndex + 1;
  const isComplete = nextIndex >= activeSession.questionCount;
  let reply = decision.reply.trim();
  if (decision.action === "next_question" && nextQuestion) {
    reply = reply.includes(nextQuestion.prompt)
      ? reply
      : `${reply}\n\n${nextQuestion.prompt}`;
  } else if (askFollowUp && !/[?？]/.test(reply)) {
    reply = `${reply} ${
      currentItem.question.followUps[0] ??
      "你能再具体说明这个判断的依据和适用边界吗？"
    }`;
  }

  const interviewerMessage: InterviewMessage = {
    id: randomUUID(),
    sessionId,
    role: "interviewer",
    content: reply,
    inputMode: null,
    questionId:
      decision.action === "next_question" && nextQuestion
        ? nextQuestion.id
        : currentItem.question.id,
    isFollowUp: askFollowUp,
    sequenceNo: activeCandidate.sequenceNo + 1,
    clientMessageId: null,
    createdAt: new Date().toISOString(),
  };
  const nextPlan = activeSession.plan.map((item, index) =>
    index === activeSession.currentQuestionIndex
      ? {
          ...item,
          followUpCount: askFollowUp
            ? currentFollowUpCount + 1
            : currentFollowUpCount,
          followUpAsked: currentFollowUpCount + (askFollowUp ? 1 : 0) > 0,
        }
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
