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

export interface VoiceTranscriptAccumulator {
  committedSegments: string[];
  activeSegment: string;
  boundaryPending: boolean;
}

export function createEmptyVoiceTranscriptAccumulator():
  VoiceTranscriptAccumulator {
  return {
    committedSegments: [],
    activeSegment: "",
    boundaryPending: false,
  };
}

function appendUniqueSegment(segments: string[], segment: string) {
  const normalized = segment.trim();
  if (!normalized || segments.at(-1) === normalized) return segments;
  return [...segments, normalized];
}

export function composeVoiceTranscript(state: VoiceTranscriptAccumulator) {
  const segments = state.activeSegment
    ? [...state.committedSegments, state.activeSegment]
    : state.committedSegments;
  return segments
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join("\n");
}

export function noteVoiceTranscriptBoundary(
  state: VoiceTranscriptAccumulator,
): VoiceTranscriptAccumulator {
  if (!state.activeSegment || state.boundaryPending) return state;
  return { ...state, boundaryPending: true };
}

/**
 * 阿里云 STT 的每个句段都会从空结果重新开始。VAD 停顿后，前端先暂存上一
 * 句；如果下一段是上一段的扩展，则继续替换当前句，否则把上一句确认并按多行
 * 累计。这样既能保留多次停顿形成的回答，也能容忍同一句识别结果的纠正。
 */
export function applyVoiceTranscriptResult(
  state: VoiceTranscriptAccumulator,
  rawText: string,
  final: boolean,
) {
  const nextText = rawText.trim();
  const previous = composeVoiceTranscript(state);
  if (!nextText) {
    return { state, previous, next: previous };
  }

  let committedSegments = state.committedSegments;
  let activeSegment = state.activeSegment;
  let boundaryPending = state.boundaryPending;
  const extendsActive =
    Boolean(activeSegment) && nextText.startsWith(activeSegment);
  const regressesActive =
    Boolean(activeSegment) &&
    activeSegment.startsWith(nextText) &&
    nextText !== activeSegment;

  const commit = (segment: string) => {
    committedSegments = appendUniqueSegment(committedSegments, segment);
  };

  if (boundaryPending && activeSegment) {
    if (nextText === activeSegment || regressesActive) {
      if (!final) {
        return { state, previous, next: previous };
      }
      commit(activeSegment);
      activeSegment = "";
      boundaryPending = false;
    } else if (extendsActive) {
      activeSegment = nextText;
      boundaryPending = false;
      if (final) {
        commit(activeSegment);
        activeSegment = "";
      }
    } else {
      // VAD 已停顿，且下一段不是上一段的扩展：确认上一段并开始新句。
      commit(activeSegment);
      activeSegment = "";
      boundaryPending = false;
      if (final) {
        commit(nextText);
      } else {
        activeSegment = nextText;
      }
    }
  } else if (activeSegment) {
    if (extendsActive) {
      activeSegment = nextText;
    } else if (regressesActive) {
      if (!final) return { state, previous, next: previous };
    } else {
      // 没有停顿边界时，新文本通常是同一句 ASR 结果的纠错。
      activeSegment = nextText;
    }
    if (final) {
      commit(activeSegment);
      activeSegment = "";
    }
  } else if (committedSegments.at(-1) !== nextText) {
    if (final) {
      commit(nextText);
    } else {
      activeSegment = nextText;
    }
  }

  const nextState = {
    committedSegments,
    activeSegment,
    boundaryPending,
  };
  return {
    state: nextState,
    previous,
    next: composeVoiceTranscript(nextState),
  };
}

/**
 * 把实时转写增量合并进可编辑草稿。
 *
 * 网关的部分识别结果通常会持续扩展；用户 typing 后也可能修改任意位置。
 * 因此只在能确定增量时追加，能完整匹配旧转写时替换，其余改写一律保留
 * 用户当前草稿，避免后续识别片段覆盖键盘输入。
 */
export function mergeVoiceTranscriptIntoDraft(
  draft: string,
  previousTranscript: string,
  nextTranscript: string,
) {
  const previous = previousTranscript.trim();
  const next = nextTranscript.trim();
  if (!next) return draft;
  if (!previous) return `${draft}${next}`;
  if (draft === previous) return next;

  if (next.startsWith(previous)) {
    return `${draft}${next.slice(previous.length)}`;
  }

  const previousIndex = draft.indexOf(previous);
  if (previousIndex >= 0) {
    return `${draft.slice(0, previousIndex)}${next}${draft.slice(
      previousIndex + previous.length,
    )}`;
  }

  if (previous.startsWith(next)) return draft;
  return draft;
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
