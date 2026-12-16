import { z } from "zod";
import { DashboardSchema } from "@/contracts/dashboard";
import {
  CreateInterviewRequestSchema,
  InterviewSessionSchema,
  SubmitAnswerRequestSchema,
  SubmitAnswerResponseSchema,
} from "@/contracts/interview";
import { KnowledgeSnippetSchema } from "@/contracts/knowledge";
import { InterviewReportSchema } from "@/contracts/report";
import { RoleSchema } from "@/contracts/role";
import {
  ProviderSettingsSchema,
  ProviderTestResultSchema,
  SaveProviderSettingsResponseSchema,
  UpdateProviderSettingsSchema,
} from "@/contracts/settings";
import {
  RealtimeVoiceIcePatchRequestSchema,
  RealtimeVoiceIcePatchResponseSchema,
  RealtimeVoiceOfferRequestSchema,
  RealtimeVoiceOfferResponseSchema,
  RealtimeVoicePlaybackEventSchema,
  RealtimeVoiceSessionRequestSchema,
  RealtimeVoiceSessionSchema,
  RealtimeVoiceSpeakMessageSchema,
  RealtimeVoiceUserTurnMessageSchema,
  SaveSpeechSettingsResponseSchema,
  SpeechSettingsSchema,
  SpeechTestResultSchema,
  SpeechTranscriptionSchema,
  UpdateSpeechSettingsSchema,
} from "@/contracts/speech";
import { interviewPaths } from "./paths/interviews";
import {
  KnowledgeSearchSchema,
  knowledgePaths,
} from "./paths/knowledge";
import { platformPaths } from "./paths/platform";
import { reportPaths } from "./paths/report";
import { settingsPaths } from "./paths/settings";
import { speechPaths } from "./paths/speech";

function toSchema(value: z.ZodType, io: "input" | "output") {
  return z.toJSONSchema(value, {
    io,
    target: "draft-2020-12",
    unrepresentable: "any",
  });
}

export function buildOpenApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: "OfferLoop API",
      version: "0.1.0",
      description: "AI 模拟面试平台的同源 REST 接口。",
    },
    servers: [{ url: "/" }],
    components: {
      schemas: {
        Role: toSchema(RoleSchema, "output"),
        InterviewSession: toSchema(InterviewSessionSchema, "output"),
        CreateInterviewRequest: toSchema(
          CreateInterviewRequestSchema,
          "input",
        ),
        SubmitAnswerRequest: toSchema(SubmitAnswerRequestSchema, "input"),
        SubmitAnswerResponse: toSchema(
          SubmitAnswerResponseSchema,
          "output",
        ),
        InterviewReport: toSchema(InterviewReportSchema, "output"),
        Dashboard: toSchema(DashboardSchema, "output"),
        KnowledgeSearchRequest: toSchema(KnowledgeSearchSchema, "input"),
        KnowledgeSnippet: toSchema(KnowledgeSnippetSchema, "output"),
        ProviderSettings: toSchema(ProviderSettingsSchema, "output"),
        UpdateProviderSettings: toSchema(
          UpdateProviderSettingsSchema,
          "input",
        ),
        ProviderTestResult: toSchema(ProviderTestResultSchema, "output"),
        SaveProviderSettingsResponse: toSchema(
          SaveProviderSettingsResponseSchema,
          "output",
        ),
        SpeechSettings: toSchema(SpeechSettingsSchema, "output"),
        UpdateSpeechSettings: toSchema(UpdateSpeechSettingsSchema, "input"),
        SpeechTestResult: toSchema(SpeechTestResultSchema, "output"),
        SpeechTranscription: toSchema(SpeechTranscriptionSchema, "output"),
        RealtimeVoiceSessionRequest: toSchema(
          RealtimeVoiceSessionRequestSchema,
          "input",
        ),
        RealtimeVoiceSession: toSchema(
          RealtimeVoiceSessionSchema,
          "output",
        ),
        RealtimeVoiceUserTurnMessage: toSchema(
          RealtimeVoiceUserTurnMessageSchema,
          "output",
        ),
        RealtimeVoiceSpeakMessage: toSchema(
          RealtimeVoiceSpeakMessageSchema,
          "input",
        ),
        RealtimeVoicePlaybackEvent: toSchema(
          RealtimeVoicePlaybackEventSchema,
          "output",
        ),
        RealtimeVoiceOfferRequest: toSchema(
          RealtimeVoiceOfferRequestSchema,
          "input",
        ),
        RealtimeVoiceOfferResponse: toSchema(
          RealtimeVoiceOfferResponseSchema,
          "output",
        ),
        RealtimeVoiceIcePatchRequest: toSchema(
          RealtimeVoiceIcePatchRequestSchema,
          "input",
        ),
        RealtimeVoiceIcePatchResponse: toSchema(
          RealtimeVoiceIcePatchResponseSchema,
          "output",
        ),
        SaveSpeechSettingsResponse: toSchema(
          SaveSpeechSettingsResponseSchema,
          "output",
        ),
        ApiError: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                details: {},
              },
            },
          },
        },
      },
    },
    paths: {
      ...platformPaths,
      ...interviewPaths,
      ...reportPaths,
      ...knowledgePaths,
      ...settingsPaths,
      ...speechPaths,
    },
    "x-contract-source": "src/contracts/*.ts",
  };
}
