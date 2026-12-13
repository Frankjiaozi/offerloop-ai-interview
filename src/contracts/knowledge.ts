import { z } from "zod";

export const KnowledgeSnippetSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  title: z.string(),
  source: z.string(),
  content: z.string(),
  score: z.number(),
});
export type KnowledgeSnippet = z.infer<typeof KnowledgeSnippetSchema>;

export const KnowledgeSourceRefSchema = z.object({
  id: z.string(),
  title: z.string(),
  source: z.string(),
  excerpt: z.string(),
  type: z.enum(["knowledge", "material"]).default("knowledge"),
});
export type KnowledgeSourceRef = z.infer<typeof KnowledgeSourceRefSchema>;

export const MaterialKindSchema = z.enum(["resume", "jd", "project"]);
export type MaterialKind = z.infer<typeof MaterialKindSchema>;

/**
 * 候选人提交的材料。summary 由服务端生成，因此不在输入契约里，
 * 避免前端伪造摘要影响提示词。
 */
export const CandidateMaterialInputSchema = z.object({
  kind: MaterialKindSchema,
  title: z.string().trim().min(1).max(60),
  content: z.string().trim().min(1).max(20000),
});
export type CandidateMaterialInput = z.infer<typeof CandidateMaterialInputSchema>;

export const CandidateMaterialSchema = CandidateMaterialInputSchema.extend({
  summary: z.string().max(200),
});
export type CandidateMaterial = z.infer<typeof CandidateMaterialSchema>;

export const CandidateMaterialsSchema = z
  .array(CandidateMaterialInputSchema)
  .max(3)
  .default([]);
export type CandidateMaterials = z.infer<typeof CandidateMaterialsSchema>;
