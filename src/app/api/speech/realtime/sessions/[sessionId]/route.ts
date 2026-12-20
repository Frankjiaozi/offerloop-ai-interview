import { handleNoContent } from "@/server/http";
import { assertLocalSpeechAccess } from "@/server/settings/access";
import { releaseRealtimeVoiceSession } from "@/server/speech/realtime-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function DELETE(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  return handleNoContent(async () => {
    assertLocalSpeechAccess(request);
    const { sessionId } = await context.params;
    await releaseRealtimeVoiceSession(sessionId);
  });
}
