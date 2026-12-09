import { z } from "zod";
import { getReadyDatabase } from "@/server/db/runtime";
import { AppError } from "@/server/errors";
import { handleApi, readJsonBody } from "@/server/http";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { findRoleBySlug } from "@/server/repositories/role-repository";

export const dynamic = "force-dynamic";

const SearchSchema = z.object({
  roleSlug: z.string().min(1),
  query: z.string().trim().min(1).max(1000),
  limit: z.number().int().min(1).max(8).default(3),
});

export function POST(request: Request) {
  return handleApi(async () => {
    const input = await readJsonBody(request, SearchSchema);
    const db = getReadyDatabase();
    const role = findRoleBySlug(db, input.roleSlug);
    if (!role) {
      throw new AppError("ROLE_NOT_FOUND", "目标岗位不存在", 404);
    }
    return retrieveKnowledge(db, role.id, input.query, input.limit);
  });
}
