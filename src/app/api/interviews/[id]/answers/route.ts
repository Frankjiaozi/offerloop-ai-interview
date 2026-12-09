import { SubmitAnswerRequestSchema } from "@/contracts";
import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi, readJsonBody } from "@/server/http";
import { submitAnswer } from "@/server/interview/service";

export const dynamic = "force-dynamic";

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    const input = await readJsonBody(request, SubmitAnswerRequestSchema);
    return submitAnswer(getReadyDatabase(), id, input);
  });
}
