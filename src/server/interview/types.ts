import { z } from "zod";
import { KnowledgeSnippetSchema } from "@/contracts/knowledge";
import { QuestionSchema } from "@/contracts/role";

export const PlanItemSchema = z.object({
  question: QuestionSchema,
  followUpAsked: z.boolean().default(false),
  sourceIds: z.array(z.string()).default([]),
  sources: z.array(KnowledgeSnippetSchema).default([]),
});
export type PlanItem = z.infer<typeof PlanItemSchema>;

export const InterviewPlanSchema = z.array(PlanItemSchema);
export type InterviewPlan = z.infer<typeof InterviewPlanSchema>;

export interface StoredSession {
  id: string;
  roleId: string;
  roleName: string;
  roleSlug: string;
  title: string;
  mode: "practice" | "stress";
  status: "in_progress" | "completed" | "abandoned";
  difficulty: "junior" | "mid" | "senior";
  interviewerTone: "supportive" | "neutral" | "challenging";
  questionCount: number;
  currentQuestionIndex: number;
  durationMinutes: number;
  elapsedSeconds: number;
  overallScore: number | null;
  plan: InterviewPlan;
  startedAt: string;
  completedAt: string | null;
  version: number;
  processingClientMessageId: string | null;
  processingClaimedAt: string | null;
  finishingToken: string | null;
  finishingStartedAt: string | null;
}
