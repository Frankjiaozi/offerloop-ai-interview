import type { AppDatabase } from "@/server/db/client";
import { AppError } from "@/server/errors";
import {
  findSessionById,
  listMessages,
  listSessions,
  recoverStaleLocks,
} from "@/server/repositories/session-repository";
import { toPublicSession } from "./mappers";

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
