import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";
import { finishInterview } from "@/server/interview/operations/finish";

export const dynamic = "force-dynamic";

export function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    return finishInterview(getReadyDatabase(), id);
  });
}
