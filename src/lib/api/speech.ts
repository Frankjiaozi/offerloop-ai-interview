import type {
  RealtimeVoiceSession,
  RealtimeVoiceSessionRequest,
  SaveSpeechSettingsResponse,
  SpeechSettings,
  SpeechTestResult,
  SpeechTranscription,
  UpdateSpeechSettings,
} from "@/contracts/speech";
import {
  RealtimeVoiceSessionSchema,
  SaveSpeechSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
  SpeechTranscriptionSchema,
} from "@/contracts/speech";
import { ApiClientError, apiFetch, binaryFetch } from "./client";

export const speechApi = {
  speechSettings: () =>
    apiFetch<SpeechSettings>(
      "/api/speech/settings",
      undefined,
      SpeechSettingsSchema,
    ),
  saveSpeechSettings: (input: UpdateSpeechSettings) =>
    apiFetch<SaveSpeechSettingsResponse>(
      "/api/speech/settings",
      {
        method: "PUT",
        body: JSON.stringify(input),
      },
      SaveSpeechSettingsResponseSchema,
    ),
  testSpeechSettings: (input: UpdateSpeechSettings) =>
    apiFetch<SpeechTestResult>(
      "/api/speech/settings/test",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      SpeechTestResultSchema,
    ),
  transcribeSpeech: (audio: Blob) =>
    binaryFetch<SpeechTranscription>(
      "/api/speech/transcribe",
      audio,
      SpeechTranscriptionSchema,
    ),
  createRealtimeVoiceSession: (input: RealtimeVoiceSessionRequest) =>
    apiFetch<RealtimeVoiceSession>(
      "/api/speech/realtime/sessions",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      RealtimeVoiceSessionSchema,
    ),
  releaseRealtimeVoiceSession: async (sessionId: string) => {
    const response = await fetch(
      `/api/speech/realtime/sessions/${encodeURIComponent(sessionId)}`,
      {
        method: "DELETE",
        cache: "no-store",
      },
    );
    if (response.ok) return;
    const payload = (await response.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string; details?: unknown };
    };
    throw new ApiClientError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `请求失败（${response.status}）`,
      response.status,
      payload.error?.details,
    );
  },
};
