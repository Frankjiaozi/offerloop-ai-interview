import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { InterviewSession } from "@/contracts/interview";
import {
  RealtimeVoiceIcePatchRequestSchema,
  RealtimeVoiceIcePatchResponseSchema,
  RealtimeVoiceOfferRequestSchema,
  RealtimeVoiceOfferResponseSchema,
  RealtimeVoiceSessionRequestSchema,
  RealtimeVoiceSessionSchema,
  type RealtimeVoiceGatewayOfferRequest,
  type RealtimeVoiceIcePatchResponse,
  type RealtimeVoiceOfferResponse,
  type RealtimeVoiceSession,
} from "@/contracts/speech";
import { AppError } from "@/server/errors";
import { getReadyDatabase } from "@/server/db/runtime";
import { deadlineAt } from "@/server/interview/operations/mappers";
import { findSessionById } from "@/server/repositories/session-repository";

interface VoiceSessionRecord {
  sessionId: string;
  interviewId: string;
  inputMode: RealtimeVoiceSession["inputMode"];
  offerUrl: string;
  expiresAt: string;
  expiresAtMs: number;
  paused: boolean;
  pcIds: Set<string>;
}

interface VoiceSessionRegistry {
  byId: Map<string, VoiceSessionRecord>;
  byInterview: Map<string, string>;
  expiryTimers: Map<string, ReturnType<typeof setTimeout>>;
}

const globals = globalThis as typeof globalThis & {
  __offerLoopRealtimeVoiceSessions?: VoiceSessionRegistry;
};

const registry =
  globals.__offerLoopRealtimeVoiceSessions ??
  (globals.__offerLoopRealtimeVoiceSessions = {
    byId: new Map(),
    byInterview: new Map(),
    expiryTimers: new Map(),
  });

function gatewayBaseUrl() {
  return (process.env.VOICE_GATEWAY_URL || "http://127.0.0.1:7860").replace(
    /\/+$/,
    "",
  );
}

async function assertSpeechGatewayReady() {
  let response: Response;
  try {
    response = await fetch(`${gatewayBaseUrl()}/internal/ready`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "无法连接实时语音网关，请确认 Voice Gateway 已启动",
      502,
    );
  }
  if (response.status === 503) {
    throw new AppError(
      "SPEECH_NOT_CONFIGURED",
      "实时语音服务尚未配置，请先完成语音识别和合成配置。",
      503,
    );
  }
  if (!response.ok) {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "实时语音网关暂时不可用",
      502,
    );
  }
}

async function closeGatewaySession(
  sessionId: string,
  reason: "session-released" | "session-expired",
) {
  try {
    await fetch(
      `${gatewayBaseUrl()}/internal/sessions/${encodeURIComponent(sessionId)}/close`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
        cache: "no-store",
        signal: AbortSignal.timeout(2_000),
      },
    );
  } catch {
    // A missing gateway already guarantees there is no live media to close.
  }
}

function clearExpiryTimer(sessionId: string) {
  const timer = registry.expiryTimers.get(sessionId);
  if (timer) clearTimeout(timer);
  registry.expiryTimers.delete(sessionId);
}

function removeSessionRecord(sessionId: string) {
  const record = registry.byId.get(sessionId);
  if (!record) return null;
  registry.byId.delete(sessionId);
  if (registry.byInterview.get(record.interviewId) === sessionId) {
    registry.byInterview.delete(record.interviewId);
  }
  clearExpiryTimer(sessionId);
  return record;
}

async function expireSession(sessionId: string) {
  const record = removeSessionRecord(sessionId);
  if (record) await closeGatewaySession(sessionId, "session-expired");
}

function sweepExpiredSessions() {
  const now = Date.now();
  for (const record of registry.byId.values()) {
    if (record.expiresAtMs <= now) {
      void expireSession(record.sessionId);
    }
  }
}

function scheduleExpiry(record: VoiceSessionRecord) {
  clearExpiryTimer(record.sessionId);
  if (record.paused) return;
  const delay = Math.max(0, record.expiresAtMs - Date.now());
  const timer = setTimeout(() => {
    registry.expiryTimers.delete(record.sessionId);
    if (registry.byId.get(record.sessionId) === record) {
      void expireSession(record.sessionId);
    }
  }, delay);
  timer.unref?.();
  registry.expiryTimers.set(record.sessionId, timer);
}

function parsePayload<T>(
  schema: z.ZodType<T>,
  input: unknown,
  code: string,
  message: string,
) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(code, message, 422, z.treeifyError(parsed.error));
  }
  return parsed.data;
}

function parseSessionId(sessionId: string) {
  return parsePayload(
    z.uuid(),
    sessionId,
    "VOICE_SESSION_INVALID",
    "sessionId 必须是 UUID",
  );
}

function publicSession(record: VoiceSessionRecord): RealtimeVoiceSession {
  return RealtimeVoiceSessionSchema.parse({
    sessionId: record.sessionId,
    interviewId: record.interviewId,
    transport: "small-webrtc",
    inputMode: record.inputMode,
    offerUrl: record.offerUrl,
    expiresAt: record.expiresAt,
  });
}

export async function createRealtimeVoiceSession(
  input: unknown,
): Promise<RealtimeVoiceSession> {
  const parsed = parsePayload(
    RealtimeVoiceSessionRequestSchema,
    input,
    "VOICE_SESSION_INVALID",
    "实时语音会话请求不符合契约",
  );
  sweepExpiredSessions();

  const interview = findSessionById(getReadyDatabase(), parsed.interviewId);
  if (!interview) {
    throw new AppError("SESSION_NOT_FOUND", "面试记录不存在", 404);
  }

  const expiresAtMs = Date.parse(deadlineAt(interview));
  if (interview.status !== "in_progress" || expiresAtMs <= Date.now()) {
    throw new AppError(
      "SESSION_FINISHED",
      "面试已结束或不在进行中，不能创建实时语音会话",
      409,
    );
  }
  await assertSpeechGatewayReady();

  const activeId = registry.byInterview.get(interview.id);
  const active = activeId ? registry.byId.get(activeId) : undefined;
  if (active && active.expiresAtMs > Date.now()) {
    throw new AppError(
      "VOICE_SESSION_ACTIVE",
      "该面试已有活跃的实时语音会话",
      409,
      {
        sessionId: active.sessionId,
        expiresAt: active.expiresAt,
      },
    );
  }
  if (activeId) removeSessionRecord(activeId);

  const sessionId = randomUUID();
  const record: VoiceSessionRecord = {
    sessionId,
    interviewId: interview.id,
    inputMode: parsed.inputMode,
    offerUrl: `/api/speech/realtime/sessions/${sessionId}/offer`,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    paused: Boolean(interview.pausedAt),
    pcIds: new Set(),
  };
  registry.byId.set(sessionId, record);
  registry.byInterview.set(interview.id, sessionId);
  if (!record.paused) scheduleExpiry(record);
  return publicSession(record);
}

function activeSessionRecord(sessionId: string) {
  const record = registry.byId.get(sessionId);
  if (!record) {
    throw new AppError(
      "VOICE_SESSION_NOT_FOUND",
      "实时语音会话不存在或已释放",
      404,
    );
  }
  const interview = findSessionById(getReadyDatabase(), record.interviewId);
  if (!interview || interview.status !== "in_progress") {
    removeSessionRecord(sessionId);
    void closeGatewaySession(sessionId, "session-released");
    throw new AppError(
      "SESSION_FINISHED",
      "绑定的面试已结束或不在进行中",
      409,
    );
  }
  if (interview.pausedAt) {
    record.paused = true;
    clearExpiryTimer(sessionId);
    return record;
  }

  const deadlineMs = Date.parse(deadlineAt(interview));
  if (deadlineMs <= Date.now()) {
    removeSessionRecord(sessionId);
    void closeGatewaySession(sessionId, "session-expired");
    throw new AppError("VOICE_SESSION_EXPIRED", "实时语音会话已过期", 410);
  }
  if (record.expiresAtMs !== deadlineMs || record.paused) {
    record.expiresAt = new Date(deadlineMs).toISOString();
    record.expiresAtMs = deadlineMs;
    record.paused = false;
    scheduleExpiry(record);
  }
  return record;
}

export function syncRealtimeVoiceSessionForInterview(
  session: Pick<
    InterviewSession,
    "id" | "status" | "pausedAt" | "deadlineAt"
  >,
) {
  const voiceSessionId = registry.byInterview.get(session.id);
  if (!voiceSessionId) return;
  const record = registry.byId.get(voiceSessionId);
  if (!record) return;

  if (session.status !== "in_progress") {
    removeSessionRecord(voiceSessionId);
    void closeGatewaySession(voiceSessionId, "session-released");
    return;
  }
  if (session.pausedAt) {
    record.paused = true;
    clearExpiryTimer(voiceSessionId);
    return;
  }

  const deadlineMs = Date.parse(session.deadlineAt);
  if (deadlineMs <= Date.now()) {
    removeSessionRecord(voiceSessionId);
    void closeGatewaySession(voiceSessionId, "session-expired");
    return;
  }
  record.expiresAt = new Date(deadlineMs).toISOString();
  record.expiresAtMs = deadlineMs;
  record.paused = false;
  scheduleExpiry(record);
}

async function gatewayRequest(
  path: string,
  init: RequestInit,
  invalidCode: "VOICE_OFFER_INVALID" | "VOICE_ICE_INVALID",
  invalidMessage: string,
) {
  let response: Response;
  try {
    response = await fetch(`${gatewayBaseUrl()}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "无法连接实时语音网关，请确认 Voice Gateway 已启动",
      502,
    );
  }
  if (response.status === 400) {
    throw new AppError(invalidCode, invalidMessage, 422);
  }
  if (response.status === 503) {
    throw new AppError(
      "SPEECH_NOT_CONFIGURED",
      "实时语音服务尚未配置，请先完成语音识别和合成配置。",
      503,
    );
  }
  if (!response.ok) {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "实时语音网关暂时不可用",
      502,
    );
  }
  return response;
}

export async function proxyRealtimeVoiceOffer(
  sessionId: string,
  input: unknown,
): Promise<RealtimeVoiceOfferResponse> {
  const parsedSessionId = parseSessionId(sessionId);
  const parsed = parsePayload(
    RealtimeVoiceOfferRequestSchema,
    input,
    "VOICE_OFFER_INVALID",
    "SDP offer 不符合 SmallWebRTC 要求",
  );
  const session = activeSessionRecord(parsedSessionId);
  await assertSpeechGatewayReady();
  const gatewayOffer = {
    ...parsed,
    request_data: {
      offerloopSessionId: session.sessionId,
      inputMode: session.inputMode,
    },
  } satisfies RealtimeVoiceGatewayOfferRequest;
  const response = await gatewayRequest(
    "/api/offer",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(gatewayOffer),
    },
    "VOICE_OFFER_INVALID",
    "SDP offer 不符合 SmallWebRTC 要求",
  );
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "实时语音网关返回了无效响应",
      502,
    );
  }
  const answer = RealtimeVoiceOfferResponseSchema.parse(payload);
  session.pcIds.add(answer.pc_id);
  return answer;
}

export async function proxyRealtimeVoiceIce(
  sessionId: string,
  input: unknown,
): Promise<RealtimeVoiceIcePatchResponse> {
  const parsedSessionId = parseSessionId(sessionId);
  const parsed = parsePayload(
    RealtimeVoiceIcePatchRequestSchema,
    input,
    "VOICE_ICE_INVALID",
    "ICE candidate 不符合 SmallWebRTC 要求",
  );
  const session = activeSessionRecord(parsedSessionId);
  if (!session.pcIds.has(parsed.pc_id)) {
    throw new AppError(
      "VOICE_ICE_INVALID",
      "ICE candidate 不属于当前语音会话",
      422,
    );
  }
  const response = await gatewayRequest(
    "/api/offer",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    },
    "VOICE_ICE_INVALID",
    "ICE candidate 不符合 SmallWebRTC 要求",
  );
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AppError(
      "VOICE_GATEWAY_UNAVAILABLE",
      "实时语音网关返回了无效响应",
      502,
    );
  }
  return RealtimeVoiceIcePatchResponseSchema.parse(payload);
}

export async function releaseRealtimeVoiceSession(sessionId: string) {
  const parsedSessionId = parseSessionId(sessionId);
  removeSessionRecord(parsedSessionId);
  await closeGatewaySession(parsedSessionId, "session-released");
}

export function releaseRealtimeVoiceSessionForInterview(
  interviewId: string,
) {
  const sessionId = registry.byInterview.get(interviewId);
  if (!sessionId) return;
  removeSessionRecord(sessionId);
  void closeGatewaySession(sessionId, "session-released");
}

export function resetRealtimeVoiceSessionsForTests() {
  for (const timer of registry.expiryTimers.values()) clearTimeout(timer);
  registry.expiryTimers.clear();
  registry.byId.clear();
  registry.byInterview.clear();
}
