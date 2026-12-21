import {
  RealtimeVoicePlaybackEventSchema,
  RealtimeVoicePauseMessageSchema,
  RealtimeVoiceSessionSchema,
  RealtimeVoiceSpeakMessageSchema,
  RealtimeVoiceUserTurnMessageSchema,
  type RealtimeVoicePlaybackEvent,
  type RealtimeVoicePauseMessage,
  type RealtimeVoiceSession,
  type RealtimeVoiceSpeakMessage,
  type RealtimeVoiceUserTurnMessage,
} from "@/contracts/speech";

export const VOICE_USER_TURN_MESSAGE = "offerloop.user-turn";
export const VOICE_SPEAK_MESSAGE = "offerloop.speak";
export const VOICE_PAUSE_TURN_MESSAGE = "offerloop.pause-turn";
export const VOICE_PAUSE_INTERVIEW_MESSAGE = "offerloop.pause-interview";
export const VOICE_SESSION_STORAGE_PREFIX = "offerloop:voice-session:";

export interface RealtimeVoiceSpeakInput {
  utteranceId: string;
  replyToTurnId?: string;
  text: string;
}

export function buildVoiceSpeakMessage(
  input: RealtimeVoiceSpeakInput,
): RealtimeVoiceSpeakMessage | null {
  const parsed = RealtimeVoiceSpeakMessageSchema.safeParse({
    type: VOICE_SPEAK_MESSAGE,
    data: input,
  });
  return parsed.success ? parsed.data : null;
}

export function buildVoicePauseTurnMessage(
  paused: boolean,
): RealtimeVoicePauseMessage {
  return RealtimeVoicePauseMessageSchema.parse({
    type: VOICE_PAUSE_TURN_MESSAGE,
    data: { paused },
  });
}

export function buildVoicePauseInterviewMessage(
  paused: boolean,
): RealtimeVoicePauseMessage {
  return RealtimeVoicePauseMessageSchema.parse({
    type: VOICE_PAUSE_INTERVIEW_MESSAGE,
    data: { paused },
  });
}

export function voiceSessionStorageKey(interviewId: string) {
  return `${VOICE_SESSION_STORAGE_PREFIX}${interviewId}`;
}

export function readStoredVoiceSession(
  storage: Pick<Storage, "getItem">,
  interviewId: string,
): RealtimeVoiceSession | null {
  const raw = storage.getItem(voiceSessionStorageKey(interviewId));
  if (!raw) return null;
  try {
    const parsed = RealtimeVoiceSessionSchema.safeParse(JSON.parse(raw));
    if (
      !parsed.success ||
      parsed.data.interviewId !== interviewId ||
      Date.parse(parsed.data.expiresAt) <= Date.now()
    ) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeStoredVoiceSession(
  storage: Pick<Storage, "setItem">,
  session: RealtimeVoiceSession,
) {
  storage.setItem(
    voiceSessionStorageKey(session.interviewId),
    JSON.stringify(session),
  );
}

export function clearStoredVoiceSession(
  storage: Pick<Storage, "removeItem">,
  interviewId: string,
) {
  storage.removeItem(voiceSessionStorageKey(interviewId));
}

export function parseVoiceUserTurnMessage(
  value: unknown,
): RealtimeVoiceUserTurnMessage | null {
  const parsed = RealtimeVoiceUserTurnMessageSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function isOversizedVoiceUserTurnMessage(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const message = value as {
    type?: unknown;
    turnId?: unknown;
    text?: unknown;
  };
  return (
    message.type === VOICE_USER_TURN_MESSAGE &&
    typeof message.turnId === "string" &&
    typeof message.text === "string" &&
    message.text.trim().length > 5000
  );
}

export function parseRealtimeVoicePlaybackEvent(
  value: unknown,
): RealtimeVoicePlaybackEvent | null {
  const parsed = RealtimeVoicePlaybackEventSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function readRealtimeVoiceError(
  error: unknown,
  fallback = "实时语音连接失败，请检查本地语音服务。",
) {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  if (error && typeof error === "object") {
    const message = error as {
      message?: unknown;
      data?: { message?: unknown; error?: unknown };
    };
    for (const candidate of [
      message.message,
      message.data?.message,
      message.data?.error,
    ]) {
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return fallback;
}
