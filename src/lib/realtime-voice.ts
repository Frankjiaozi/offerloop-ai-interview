export const VOICE_USER_TURN_MESSAGE = "offerloop.user-turn";
export const VOICE_SPEAK_MESSAGE = "offerloop.speak";

const configuredVoiceGatewayUrl =
  process.env.NEXT_PUBLIC_VOICE_GATEWAY_URL || "http://localhost:7860";

export function getVoiceGatewayOfferUrl(baseUrl = configuredVoiceGatewayUrl) {
  return `${baseUrl.replace(/\/+$/, "")}/api/offer`;
}

export interface VoiceUserTurn {
  turnId: string;
  text: string;
}

export function parseVoiceUserTurnMessage(
  value: unknown,
): VoiceUserTurn | null {
  if (!value || typeof value !== "object") return null;
  const message = value as Record<string, unknown>;
  if (message.type !== VOICE_USER_TURN_MESSAGE) return null;
  if (typeof message.turnId !== "string") return null;
  if (typeof message.text !== "string") return null;

  const turnId = message.turnId.trim();
  const text = message.text.trim();
  return turnId && text ? { turnId, text } : null;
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
