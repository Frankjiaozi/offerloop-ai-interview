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
});
export type KnowledgeSourceRef = z.infer<typeof KnowledgeSourceRefSchema>;
