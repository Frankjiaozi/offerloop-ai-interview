import { z } from "zod";
import { handleApi, readJsonBody } from "@/server/http";
import { assertLocalSettingsAccess } from "@/server/settings/access";
import {
  getSpeechSettings,
  saveSpeechSettings,
} from "@/server/speech/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request) {
  return handleApi(() => {
    assertLocalSettingsAccess(request);
    return getSpeechSettings();
  });
}

export function PUT(request: Request) {
  return handleApi(async () => {
    assertLocalSettingsAccess(request);
    const input = await readJsonBody(request, z.unknown());
    const settings = saveSpeechSettings(input);
    return {
      settings,
      restartRequired: false,
      message: "阿里云语音配置已写入 .env.local，并已立即生效。",
    };
  });
}
