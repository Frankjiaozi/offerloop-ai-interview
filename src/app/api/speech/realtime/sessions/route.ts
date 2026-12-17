import { z } from "zod";
import { handleApi, readJsonBody } from "@/server/http";
import { assertLocalSpeechAccess } from "@/server/settings/access";
import { createRealtimeVoiceSession } from "@/server/speech/realtime-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(request: Request) {
  return handleApi(async () => {
    assertLocalSpeechAccess(request);
    const input = await readJsonBody(request, z.unknown());
    return createRealtimeVoiceSession(input);
  }, 201);
}
