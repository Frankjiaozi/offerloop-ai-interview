import { SetInterviewPausedRequestSchema } from "@/contracts/interview";
import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi, readJsonBody } from "@/server/http";
import { setInterviewPaused } from "@/server/interview/operations/pause";

export const dynamic = "force-dynamic";

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    const input = await readJsonBody(request, SetInterviewPausedRequestSchema);
    return setInterviewPaused(getReadyDatabase(), id, input);
  });
}
