import { z } from "zod";
import { KnowledgeSnippetSchema } from "@/contracts/knowledge";
import { QuestionSchema } from "@/contracts/role";

export const PlanItemSchema = z.object({
  question: QuestionSchema,
  followUpCount: z.number().int().min(0).optional(),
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
 * summary 由服务端生成；历史数据可能缺失或为空白，Schema 保留 optional（不设 min(1)），
 * 读取解析后由 normalizeStoredMaterials 统一归一为 ""，避免旧数据解析失败或下游 trim 崩溃。
 */
export const StoredMaterialSchema = z.object({
  id: z.string().default(""),
  kind: z.enum(["resume", "jd", "project"]).default("resume"),
  title: z.string().default(""),
  content: z.string().default(""),
  summary: z.string().optional(),
});
export type ParsedStoredMaterial = z.infer<typeof StoredMaterialSchema>;

export const StoredMaterialsSchema = z.array(StoredMaterialSchema).default([]);
export type ParsedStoredMaterials = z.infer<typeof StoredMaterialsSchema>;

/** 读取归一后的存储材料：summary 一定为 string（缺失/纯空白已转为 ""），可直接透传给 AI */
export type StoredMaterial = Omit<ParsedStoredMaterial, "summary"> & {
  summary: string;
};
export type StoredMaterials = StoredMaterial[];

/**
 * 存储读取公共归一：历史材料 summary 缺失或为纯空白时统一转为 ""；
 * 其他字段原样保留，不做过滤、截断或摘要。
 */
export function normalizeStoredMaterials(
  materials: readonly ParsedStoredMaterial[],
): StoredMaterials {
  return materials.map((material) => {
    const summary = material.summary;
    return {
      ...material,
      summary:
        typeof summary === "string" && summary.trim().length > 0 ? summary : "",
    };
  });
}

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
  pausedAt?: string | null;
  pausedDurationMs?: number;
  version: number;
  processingClientMessageId: string | null;
  processingClaimedAt: string | null;
  finishingToken: string | null;
  finishingStartedAt: string | null;
}
