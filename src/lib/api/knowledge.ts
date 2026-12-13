import { z } from "zod";
import type { KnowledgeSnippet } from "@/contracts/knowledge";
import { KnowledgeSnippetSchema } from "@/contracts/knowledge";
import { apiFetch } from "./client";

export const knowledgeApi = {
  searchKnowledge: (roleSlug: string, query: string) =>
    apiFetch<KnowledgeSnippet[]>(
      "/api/knowledge/search",
      {
        method: "POST",
        body: JSON.stringify({ roleSlug, query, limit: 5 }),
      },
      z.array(KnowledgeSnippetSchema),
    ),
};
