import type {
  CreateInterviewRequest,
  Dashboard,
  InterviewReport,
  InterviewSession,
  KnowledgeSnippet,
  ProviderSettings,
  ProviderTestResult,
  Role,
  SaveProviderSettingsResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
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
  SaveProviderSettingsResponseSchema,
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
};
