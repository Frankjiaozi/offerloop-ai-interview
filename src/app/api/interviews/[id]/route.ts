import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";
import { getInterview } from "@/server/interview/operations/queries";

export const dynamic = "force-dynamic";

export function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    return getInterview(getReadyDatabase(), id);
  });
}
