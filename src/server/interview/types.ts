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

/**
 * 会话内持久化的候选人材料。所有字段给默认值或设为可选，
 * 保证历史会话（无该字段或字段不全）也能被正常解析，不会因解析失败中断面试流程。
 * summary 由服务端生成，因此设为可选。
 */
export const StoredMaterialSchema = z.object({
  id: z.string().default(""),
  kind: z.enum(["resume", "jd", "project"]).default("resume"),
  title: z.string().default(""),
  content: z.string().default(""),
  summary: z.string().optional(),
});
export type StoredMaterial = z.infer<typeof StoredMaterialSchema>;

export const StoredMaterialsSchema = z.array(StoredMaterialSchema).default([]);
export type StoredMaterials = z.infer<typeof StoredMaterialsSchema>;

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
  /** 本次面试携带的候选人材料，旧会话或未提交材料时为空。可选，避免影响既有创建逻辑。 */
  materials?: StoredMaterials;
  startedAt: string;
  completedAt: string | null;
  version: number;
  processingClientMessageId: string | null;
  processingClaimedAt: string | null;
  finishingToken: string | null;
  finishingStartedAt: string | null;
}
