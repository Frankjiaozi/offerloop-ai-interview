import type {
  SaveSpeechSettingsResponse,
  SpeechSettings,
  SpeechTestResult,
  UpdateSpeechSettings,
} from "@/contracts/speech";
import {
  SaveSpeechSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
} from "@/contracts/speech";
import { apiFetch } from "./client";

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
};
