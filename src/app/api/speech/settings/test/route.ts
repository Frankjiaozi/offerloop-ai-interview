import { z } from "zod";
import { handleApi, readJsonBody } from "@/server/http";
import { assertLocalSettingsAccess } from "@/server/settings/access";
import { testAliyunSpeechConfig } from "@/server/speech/aliyun";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(request: Request) {
  return handleApi(async () => {
    assertLocalSettingsAccess(request);
    const input = await readJsonBody(request, z.unknown());
    return testAliyunSpeechConfig(input);
  });
}
