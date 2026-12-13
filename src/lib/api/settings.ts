import type {
  ProviderSettings,
  ProviderTestResult,
  SaveProviderSettingsResponse,
  UpdateProviderSettings,
} from "@/contracts/settings";
import {
  ProviderSettingsSchema,
  ProviderTestResultSchema,
  SaveProviderSettingsResponseSchema,
} from "@/contracts/settings";
import { apiFetch } from "./client";

export const settingsApi = {
  settings: () =>
    apiFetch<ProviderSettings>(
      "/api/settings",
      undefined,
      ProviderSettingsSchema,
    ),
  saveSettings: (input: UpdateProviderSettings) =>
    apiFetch<SaveProviderSettingsResponse>(
      "/api/settings",
      {
        method: "PUT",
        body: JSON.stringify(input),
      },
      SaveProviderSettingsResponseSchema,
    ),
  testSettings: (input: UpdateProviderSettings) =>
    apiFetch<ProviderTestResult>(
      "/api/settings/test",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      ProviderTestResultSchema,
    ),
};
