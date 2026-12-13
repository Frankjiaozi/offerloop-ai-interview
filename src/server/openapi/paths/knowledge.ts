import { z } from "zod";
import { errorResponse } from "../helpers";

export const KnowledgeSearchSchema = z.object({
  roleSlug: z.string().min(1),
  query: z.string().trim().min(1).max(1000),
  limit: z.number().int().min(1).max(8).default(3),
});

export const knowledgePaths = {
  "/api/knowledge/search": {
    post: {
      summary: "在指定岗位知识库中检索 RAG 上下文",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/KnowledgeSearchRequest",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "匹配的本地知识片段",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: { $ref: "#/components/schemas/KnowledgeSnippet" },
              },
            },
          },
        },
        "404": errorResponse("岗位不存在"),
        "422": errorResponse("参数错误"),
      },
    },
  },
};
