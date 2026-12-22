import {
  InterviewMessageSchema,
  type InterviewMessage,
} from "@/contracts/interview";
import type { InputMode } from "@/contracts/common";
import type { AppDatabase } from "@/server/db/client";
import { parseJson } from "@/server/db/helpers";
import {
  InterviewPlanSchema,
  StoredMaterialsSchema,
  normalizeStoredMaterials,
  type InterviewPlan,
  type StoredSession,
} from "@/server/interview/types";

interface SessionRow {
  id: string;
  role_id: string;
  role_name: string;
  role_slug: string;
  title: string;
  mode: StoredSession["mode"];
  status: StoredSession["status"];
  difficulty: StoredSession["difficulty"];
  interviewer_tone: StoredSession["interviewerTone"];
  question_count: number;
  current_question_index: number;
  duration_minutes: number;
  elapsed_seconds: number;
  overall_score: number | null;
  plan_json: string;
  started_at: string;
  completed_at: string | null;
  paused_at: string | null;
  paused_duration_ms: number;
  version: number;
  processing_client_message_id: string | null;
  processing_claimed_at: string | null;
  finishing_token: string | null;
  finishing_started_at: string | null;
  materials_json: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  sequence_no: number;
  role: InterviewMessage["role"];
  content: string;
  input_mode: InputMode | null;
  question_id: string | null;
  client_message_id: string | null;
  is_follow_up: number;
  created_at: string;
}

function mapSession(row: SessionRow): StoredSession {
  return {
    id: row.id,
    roleId: row.role_id,
    roleName: row.role_name,
    roleSlug: row.role_slug,
    title: row.title,
    mode: row.mode,
    status: row.status,
    difficulty: row.difficulty,
    interviewerTone: row.interviewer_tone,
    questionCount: row.question_count,
    currentQuestionIndex: row.current_question_index,
    durationMinutes: row.duration_minutes,
    elapsedSeconds: row.elapsed_seconds,
    overallScore: row.overall_score,
    plan: parseJson(row.plan_json, InterviewPlanSchema),
    materials: normalizeStoredMaterials(
      parseJson(row.materials_json, StoredMaterialsSchema),
    ),
    startedAt: row.started_at,
    completedAt: row.completed_at,
    pausedAt: row.paused_at,
    pausedDurationMs: row.paused_duration_ms,
    version: row.version,
    processingClientMessageId: row.processing_client_message_id,
    processingClaimedAt: row.processing_claimed_at,
    finishingToken: row.finishing_token,
    finishingStartedAt: row.finishing_started_at,
  };
}

export function mapMessage(row: MessageRow): InterviewMessage {
  return InterviewMessageSchema.parse({
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    inputMode: row.input_mode,
    questionId: row.question_id,
    isFollowUp: Boolean(row.is_follow_up),
    sequenceNo: row.sequence_no,
    clientMessageId: row.client_message_id,
    createdAt: row.created_at,
  });
}

const sessionSelect = `
  SELECT
    s.*,
    r.name AS role_name,
    r.slug AS role_slug
  FROM interview_sessions s
  JOIN roles r ON r.id = s.role_id
`;

export function findSessionById(db: AppDatabase, id: string) {
  const row = db
    .prepare(`${sessionSelect} WHERE s.id = ?`)
    .get(id) as SessionRow | undefined;
  return row ? mapSession(row) : null;
}

export function listSessions(db: AppDatabase, limit = 10) {
  const rows = db
    .prepare(`${sessionSelect} ORDER BY s.started_at DESC LIMIT ?`)
    .all(limit) as unknown as SessionRow[];
  return rows.map(mapSession);
}

export function createSessionRecord(
  db: AppDatabase,
  session: Omit<StoredSession, "plan"> & { plan: InterviewPlan },
) {
  db.prepare(`
    INSERT INTO interview_sessions (
      id, role_id, title, mode, status, difficulty, interviewer_tone,
      question_count, current_question_index, duration_minutes,
      elapsed_seconds, overall_score, plan_json, started_at, completed_at,
      version, processing_client_message_id, processing_claimed_at,
      finishing_token, finishing_started_at, materials_json,
      paused_at, paused_duration_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    session.id,
    session.roleId,
    session.title,
    session.mode,
    session.status,
    session.difficulty,
    session.interviewerTone,
    session.questionCount,
    session.currentQuestionIndex,
    session.durationMinutes,
    session.elapsedSeconds,
    session.overallScore,
    JSON.stringify(session.plan),
    session.startedAt,
    session.completedAt,
    session.version,
    session.processingClientMessageId,
    session.processingClaimedAt,
    session.finishingToken,
    session.finishingStartedAt,
    JSON.stringify(session.materials ?? []),
    session.pausedAt ?? null,
    session.pausedDurationMs ?? 0,
  );
}

export function pauseSessionRecord(
  db: AppDatabase,
  sessionId: string,
  pausedAt: string,
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET paused_at = ?,
        version = version + 1
    WHERE id = ?
      AND status = 'in_progress'
      AND paused_at IS NULL
      AND processing_client_message_id IS NULL
      AND finishing_token IS NULL
  `).run(pausedAt, sessionId);
  return Number(result.changes) > 0;
}

export function resumeSessionRecord(
  db: AppDatabase,
  sessionId: string,
  pausedDurationMs: number,
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET paused_at = NULL,
        paused_duration_ms = ?,
        version = version + 1
    WHERE id = ?
      AND status = 'in_progress'
      AND paused_at IS NOT NULL
      AND processing_client_message_id IS NULL
      AND finishing_token IS NULL
  `).run(pausedDurationMs, sessionId);
  return Number(result.changes) > 0;
}

export function listMessages(db: AppDatabase, sessionId: string) {
  const rows = db
    .prepare(
      "SELECT * FROM interview_messages WHERE session_id = ? ORDER BY sequence_no ASC",
    )
    .all(sessionId) as unknown as MessageRow[];
  return rows.map(mapMessage);
}

export function findMessageByClientId(
  db: AppDatabase,
  sessionId: string,
  clientMessageId: string,
) {
  const row = db
    .prepare(
      "SELECT * FROM interview_messages WHERE session_id = ? AND client_message_id = ?",
    )
    .get(sessionId, clientMessageId) as MessageRow | undefined;
  return row ? mapMessage(row) : null;
}

export function nextMessageSequence(db: AppDatabase, sessionId: string) {
  const row = db
    .prepare(
      "SELECT COALESCE(MAX(sequence_no), 0) + 1 AS sequence FROM interview_messages WHERE session_id = ?",
    )
    .get(sessionId) as { sequence: number };
  return row.sequence;
}

export function insertMessage(
  db: AppDatabase,
  message: InterviewMessage,
) {
  db.prepare(`
    INSERT INTO interview_messages (
      id, session_id, sequence_no, role, content, input_mode,
      question_id, client_message_id, is_follow_up, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    message.id,
    message.sessionId,
    message.sequenceNo,
    message.role,
    message.content,
    message.inputMode,
    message.questionId,
    message.clientMessageId,
    message.isFollowUp ? 1 : 0,
    message.createdAt,
  );
}

export function claimAnswerProcessing(
  db: AppDatabase,
  args: {
    sessionId: string;
    expectedVersion: number;
    clientMessageId: string;
    claimedAt: string;
  },
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET processing_client_message_id = ?,
        processing_claimed_at = ?,
        version = version + 1
    WHERE id = ?
      AND version = ?
      AND status = 'in_progress'
      AND processing_client_message_id IS NULL
      AND finishing_token IS NULL
  `).run(
    args.clientMessageId,
    args.claimedAt,
    args.sessionId,
    args.expectedVersion,
  );
  return Number(result.changes) > 0;
}

export function releaseAnswerProcessing(
  db: AppDatabase,
  args: { sessionId: string; clientMessageId: string },
) {
  db.prepare(`
    UPDATE interview_sessions
    SET processing_client_message_id = NULL,
        processing_claimed_at = NULL,
        version = version + 1
    WHERE id = ? AND processing_client_message_id = ?
  `).run(args.sessionId, args.clientMessageId);
}

export function commitAnswerProcessing(
  db: AppDatabase,
  args: {
    sessionId: string;
    clientMessageId: string;
    expectedVersion: number;
    plan: InterviewPlan;
    currentQuestionIndex: number;
  },
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET plan_json = ?,
        current_question_index = ?,
        processing_client_message_id = NULL,
        processing_claimed_at = NULL,
        version = version + 1
    WHERE id = ?
      AND version = ?
      AND status = 'in_progress'
      AND processing_client_message_id = ?
      AND finishing_token IS NULL
  `).run(
    JSON.stringify(args.plan),
    args.currentQuestionIndex,
    args.sessionId,
    args.expectedVersion,
    args.clientMessageId,
  );
  return Number(result.changes) > 0;
}

export function claimFinishProcessing(
  db: AppDatabase,
  args: {
    sessionId: string;
    expectedVersion: number;
    token: string;
    startedAt: string;
  },
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET finishing_token = ?,
        finishing_started_at = ?,
        version = version + 1
    WHERE id = ?
      AND version = ?
      AND status = 'in_progress'
      AND processing_client_message_id IS NULL
      AND finishing_token IS NULL
  `).run(
    args.token,
    args.startedAt,
    args.sessionId,
    args.expectedVersion,
  );
  return Number(result.changes) > 0;
}

export function releaseFinishProcessing(
  db: AppDatabase,
  sessionId: string,
  token: string,
) {
  db.prepare(`
    UPDATE interview_sessions
    SET finishing_token = NULL,
        finishing_started_at = NULL,
        version = version + 1
    WHERE id = ? AND finishing_token = ?
  `).run(sessionId, token);
}

export function commitFinishedSession(
  db: AppDatabase,
  args: {
    sessionId: string;
    token: string;
    expectedVersion: number;
    score: number;
    elapsedSeconds: number;
    completedAt: string;
  },
) {
  const result = db.prepare(`
    UPDATE interview_sessions
    SET status = 'completed',
        overall_score = ?,
        elapsed_seconds = ?,
        completed_at = ?,
        paused_at = NULL,
        finishing_token = NULL,
        finishing_started_at = NULL,
        version = version + 1
    WHERE id = ?
      AND version = ?
      AND status = 'in_progress'
      AND finishing_token = ?
      AND processing_client_message_id IS NULL
  `).run(
    args.score,
    args.elapsedSeconds,
    args.completedAt,
    args.sessionId,
    args.expectedVersion,
    args.token,
  );
  return Number(result.changes) > 0;
}

export function getSessionAggregates(db: AppDatabase) {
  return db.prepare(`
    SELECT
      COUNT(*) AS completed_count,
      COALESCE(SUM(elapsed_seconds), 0) AS total_seconds
    FROM interview_sessions
    WHERE status = 'completed'
  `).get() as { completed_count: number; total_seconds: number };
}

export function recoverStaleLocks(db: AppDatabase, now = new Date()) {
  const cutoff = new Date(now.getTime() - 10 * 60_000).toISOString();
  const staleAnswers = db.prepare(`
    UPDATE interview_sessions
    SET processing_client_message_id = NULL,
        processing_claimed_at = NULL,
        version = version + 1
    WHERE status = 'in_progress'
      AND processing_claimed_at IS NOT NULL
      AND processing_claimed_at < ?
  `).run(cutoff);
  const staleFinishes = db.prepare(`
    UPDATE interview_sessions
    SET finishing_token = NULL,
        finishing_started_at = NULL,
        version = version + 1
    WHERE status = 'in_progress'
      AND finishing_started_at IS NOT NULL
      AND finishing_started_at < ?
  `).run(cutoff);
  return Number(staleAnswers.changes) + Number(staleFinishes.changes);
}
