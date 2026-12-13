import { randomUUID } from "node:crypto";
import type { CreateInterviewRequest } from "@/contracts/interview";
import type { AppDatabase } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { AppError } from "@/server/errors";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { listQuestionsForRole } from "@/server/repositories/question-repository";
import { findRoleBySlug } from "@/server/repositories/role-repository";
import {
  createSessionRecord,
  insertMessage,
  listMessages,
} from "@/server/repositories/session-repository";
import type { InterviewPlan, StoredSession } from "../types";
import { openingMessage, toPublicSession } from "./mappers";
import {
  chooseQuestions,
  normalizeCreateRequest,
  toneFor,
} from "./planner";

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
