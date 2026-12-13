import type {
  SaveSpeechSettingsResponse,
  SpeechSettings,
  SpeechTestResult,
  SpeechTranscription,
  UpdateSpeechSettings,
} from "@/contracts/speech";
import {
  SaveSpeechSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
  SpeechTranscriptionSchema,
} from "@/contracts/speech";
import { apiFetch, binaryFetch } from "./client";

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
};
