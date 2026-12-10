import type {
  CreateInterviewRequest,
  Dashboard,
  InterviewReport,
  InterviewSession,
  KnowledgeSnippet,
  ProviderSettings,
  ProviderTestResult,
  Role,
  SaveSpeechSettingsResponse,
  SaveProviderSettingsResponse,
  SpeechSettings,
  SpeechTestResult,
  SpeechTranscription,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
  UpdateSpeechSettings,
  UpdateProviderSettings,
} from "@/contracts";
import {
  DashboardSchema,
  InterviewReportSchema,
  InterviewSessionSchema,
  KnowledgeSnippetSchema,
  ProviderSettingsSchema,
  ProviderTestResultSchema,
  RoleSchema,
  SaveSpeechSettingsResponseSchema,
  SaveProviderSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
  SpeechTranscriptionSchema,
  SubmitAnswerResponseSchema,
} from "@/contracts";
import { z } from "zod";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function apiFetch<T>(
  path: string,
  init: RequestInit | undefined,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new ApiClientError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `请求失败（${response.status}）`,
      response.status,
    );
  }
  const payload = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiClientError(
      "CONTRACT_MISMATCH",
      "接口响应与前端契约不一致",
      response.status,
    );
  }
  return parsed.data;
}

async function binaryFetch<T>(
  path: string,
  audio: Blob,
  schema: z.ZodType<T>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": audio.type || "audio/wav" },
      body: audio,
      cache: "no-store",
      signal: AbortSignal.timeout(70_000),
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      ["AbortError", "TimeoutError"].includes(error.name)
    ) {
      throw new ApiClientError(
        "REQUEST_TIMEOUT",
        "语音识别请求超时，请稍后重试。",
        504,
      );
    }
    throw new ApiClientError(
      "REQUEST_FAILED",
      "无法连接语音识别服务。",
      0,
    );
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new ApiClientError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `请求失败（${response.status}）`,
      response.status,
    );
  }
  const payload = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiClientError(
      "CONTRACT_MISMATCH",
      "接口响应与前端契约不一致",
      response.status,
    );
  }
  return parsed.data;
}

export const api = {
  dashboard: () =>
    apiFetch<Dashboard>("/api/dashboard", undefined, DashboardSchema),
  roles: () => apiFetch<Role[]>("/api/roles", undefined, z.array(RoleSchema)),
  createInterview: (input: CreateInterviewRequest) =>
    apiFetch<InterviewSession>("/api/interviews", {
      method: "POST",
      body: JSON.stringify(input),
    }, InterviewSessionSchema),
  interviews: (limit = 20) =>
    apiFetch<InterviewSession[]>(
      `/api/interviews?limit=${limit}`,
      undefined,
      z.array(InterviewSessionSchema),
    ),
  interview: (id: string) =>
    apiFetch<InterviewSession>(
      `/api/interviews/${id}`,
      undefined,
      InterviewSessionSchema,
    ),
  answer: (id: string, input: SubmitAnswerRequest) =>
    apiFetch<SubmitAnswerResponse>(`/api/interviews/${id}/answers`, {
      method: "POST",
      body: JSON.stringify(input),
    }, SubmitAnswerResponseSchema),
  finish: (id: string) =>
    apiFetch<InterviewReport>(`/api/interviews/${id}/finish`, {
      method: "POST",
    }, InterviewReportSchema),
  report: (id: string) =>
    apiFetch<InterviewReport>(
      `/api/interviews/${id}/report`,
      undefined,
      InterviewReportSchema,
    ),
  searchKnowledge: (roleSlug: string, query: string) =>
    apiFetch<KnowledgeSnippet[]>("/api/knowledge/search", {
      method: "POST",
      body: JSON.stringify({ roleSlug, query, limit: 5 }),
    }, z.array(KnowledgeSnippetSchema)),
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
