import { CreateInterviewRequestSchema } from "@/contracts/interview";
import { z } from "zod";
import { getReadyDatabase } from "@/server/db/runtime";
import {
  handleApi,
  parseQuery,
  readJsonBody,
} from "@/server/http";
import { createInterview } from "@/server/interview/operations/create";
import { listInterviews } from "@/server/interview/operations/queries";

export const dynamic = "force-dynamic";

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export function GET(request: Request) {
  return handleApi(() => {
    const { limit } = parseQuery(request, ListQuerySchema);
    return listInterviews(getReadyDatabase(), limit);
  });
}

export function POST(request: Request) {
  return handleApi(async () => {
    const input = await readJsonBody(request, CreateInterviewRequestSchema);
    return createInterview(getReadyDatabase(), input);
  }, 201);
}
