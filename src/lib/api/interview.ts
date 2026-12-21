import { z } from "zod";
import type { Dashboard } from "@/contracts/dashboard";
import type {
  CreateInterviewRequest,
  InterviewSession,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
} from "@/contracts/interview";
import type { InterviewReport } from "@/contracts/report";
import type { Role } from "@/contracts/role";
import {
  InterviewSessionSchema,
  SubmitAnswerResponseSchema,
} from "@/contracts/interview";
import { DashboardSchema } from "@/contracts/dashboard";
import { InterviewReportSchema } from "@/contracts/report";
import { RoleSchema } from "@/contracts/role";
import { apiFetch } from "./client";

export const interviewApi = {
  dashboard: () =>
    apiFetch<Dashboard>("/api/dashboard", undefined, DashboardSchema),
  roles: () => apiFetch<Role[]>("/api/roles", undefined, z.array(RoleSchema)),
  createInterview: (input: CreateInterviewRequest) =>
    apiFetch<InterviewSession>(
      "/api/interviews",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      InterviewSessionSchema,
    ),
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
    apiFetch<SubmitAnswerResponse>(
      `/api/interviews/${id}/answers`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      SubmitAnswerResponseSchema,
    ),
  setPaused: (id: string, paused: boolean) =>
    apiFetch<InterviewSession>(
      `/api/interviews/${id}/pause`,
      {
        method: "POST",
        body: JSON.stringify({ paused }),
      },
      InterviewSessionSchema,
    ),
  finish: (id: string) =>
    apiFetch<InterviewReport>(
      `/api/interviews/${id}/finish`,
      {
        method: "POST",
      },
      InterviewReportSchema,
    ),
  report: (id: string) =>
    apiFetch<InterviewReport>(
      `/api/interviews/${id}/report`,
      undefined,
      InterviewReportSchema,
    ),
};
