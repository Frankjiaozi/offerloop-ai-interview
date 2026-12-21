import type { SetInterviewPausedRequest } from "@/contracts/interview";
import type { AppDatabase } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { AppError } from "@/server/errors";
import {
  findSessionById,
  pauseSessionRecord,
  resumeSessionRecord,
} from "@/server/repositories/session-repository";
import { getInterview } from "./queries";

export function setInterviewPaused(
  db: AppDatabase,
  sessionId: string,
  input: SetInterviewPausedRequest,
) {
  transaction(db, () => {
    const session = findSessionById(db, sessionId);
    if (!session) {
      throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
    }
    if (session.status !== "in_progress") {
      throw new AppError("SESSION_FINISHED", "面试已经结束", 409);
    }
    if (session.finishingToken || session.processingClientMessageId) {
      throw new AppError(
        "SESSION_BUSY",
        session.pausedAt
          ? "面试正在结束处理，暂时不能继续"
          : "正在处理上一条回答，请完成后再暂停",
        409,
      );
    }
    if (input.paused) {
      if (session.pausedAt) return;
      if (!pauseSessionRecord(db, sessionId, new Date().toISOString())) {
        throw new AppError("SESSION_BUSY", "面试状态已变化，请刷新后重试", 409);
      }
      return;
    }
    if (!session.pausedAt) return;
    const pausedDurationMs =
      (session.pausedDurationMs ?? 0) +
      Math.max(0, Date.now() - Date.parse(session.pausedAt));
    if (!resumeSessionRecord(db, sessionId, pausedDurationMs)) {
      throw new AppError("SESSION_BUSY", "面试状态已变化，请刷新后重试", 409);
    }
  });
  return getInterview(db, sessionId);
}
