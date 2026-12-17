import { z } from "zod";
import { handleApi, readJsonBody } from "@/server/http";
import { assertLocalSpeechAccess } from "@/server/settings/access";
import {
  proxyRealtimeVoiceIce,
  proxyRealtimeVoiceOffer,
} from "@/server/speech/realtime-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  return handleApi(async () => {
    assertLocalSpeechAccess(request);
    const { sessionId } = await context.params;
    const input = await readJsonBody(request, z.unknown());
    return proxyRealtimeVoiceOffer(sessionId, input);
  });
}

export function PATCH(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  return handleApi(async () => {
    assertLocalSpeechAccess(request);
    const { sessionId } = await context.params;
    const input = await readJsonBody(request, z.unknown());
    return proxyRealtimeVoiceIce(sessionId, input);
  });
}
