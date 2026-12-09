import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";
import { getInterviewReport } from "@/server/interview/service";

export const dynamic = "force-dynamic";

export function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    return getInterviewReport(getReadyDatabase(), id);
  });
}
