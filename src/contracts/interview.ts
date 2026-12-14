import { z } from "zod";
import {
  DifficultySchema,
  InputModeSchema,
  InterviewModeSchema,
  IsoDateTimeSchema,
  SessionStatusSchema,
} from "./common";
import { CandidateMaterialsSchema } from "./knowledge";
import { QuestionSchema } from "./role";

export const InterviewMessageSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  role: z.enum(["interviewer", "candidate", "system"]),
  content: z.string(),
  inputMode: InputModeSchema.nullable(),
  questionId: z.string().nullable(),
  isFollowUp: z.boolean(),
  sequenceNo: z.number().int().positive(),
  clientMessageId: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type InterviewMessage = z.infer<typeof InterviewMessageSchema>;

export const InterviewSessionSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  roleName: z.string(),
  roleSlug: z.string(),
  title: z.string(),
  mode: InterviewModeSchema,
  status: SessionStatusSchema,
  difficulty: DifficultySchema,
  interviewerTone: z.enum(["supportive", "neutral", "challenging"]),
  questionCount: z.number().int().positive(),
  currentQuestionIndex: z.number().int().min(0),
  durationMinutes: z.number().int().positive(),
  elapsedSeconds: z.number().int().min(0),
  overallScore: z.number().min(0).max(100).nullable(),
  startedAt: IsoDateTimeSchema,
  completedAt: IsoDateTimeSchema.nullable(),
  currentQuestion: QuestionSchema.nullable(),
  messages: z.array(InterviewMessageSchema).optional(),
  deadlineAt: IsoDateTimeSchema,
});
export type InterviewSession = z.infer<typeof InterviewSessionSchema>;

export const CreateInterviewRequestSchema = z.object({
  roleSlug: z.string().min(1),
  difficulty: DifficultySchema.default("mid"),
  mode: InterviewModeSchema.default("practice"),
  questionCount: z.number().int().min(3).max(10).default(5),
  durationMinutes: z.number().int().min(5).max(60).default(30),
  focusAreas: z.array(z.string()).max(5).default([]),
  materials: CandidateMaterialsSchema,
});
export type CreateInterviewRequest = z.input<
  typeof CreateInterviewRequestSchema
>;

export const SubmitAnswerRequestSchema = z.object({
  content: z.string().trim().min(2).max(5000),
  inputMode: InputModeSchema.default("text"),
  clientMessageId: z.uuid(),
});
export type SubmitAnswerRequest = z.input<typeof SubmitAnswerRequestSchema>;

export const SubmitAnswerResponseSchema = z.object({
  candidateMessage: InterviewMessageSchema,
  interviewerMessage: InterviewMessageSchema,
  currentQuestionIndex: z.number().int().min(0),
  isComplete: z.boolean(),
  progress: z.number().min(0).max(1),
  usedFollowUp: z.boolean(),
  nextQuestion: QuestionSchema.nullable(),
});
export type SubmitAnswerResponse = z.infer<
  typeof SubmitAnswerResponseSchema
>;
