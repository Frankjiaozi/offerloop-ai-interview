import { SetInterviewPausedRequestSchema } from "@/contracts/interview";
import { getReadyDatabase } from "@/server/db/runtime";
import { AppError } from "@/server/errors";
import { handleApi } from "@/server/http";
import { setInterviewPaused } from "@/server/interview/operations/pause";
import { syncRealtimeVoiceSessionForInterview } from "@/server/speech/realtime-sessions";

export const dynamic = "force-dynamic";

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleApi(async () => {
    const { id } = await context.params;
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError(
        "VALIDATION_ERROR",
        "请求体必须是合法 JSON",
        422,
      );
    }
    const input = SetInterviewPausedRequestSchema.parse(payload);
    const session = setInterviewPaused(getReadyDatabase(), id, input);
    syncRealtimeVoiceSessionForInterview(session);
    return session;
  });
}
