import { handleApi, readJsonBody } from "@/server/http";
import {
  getProviderSettings,
  saveProviderSettings,
} from "@/server/settings/service";
import { assertLocalSettingsAccess } from "@/server/settings/access";
import { z } from "zod";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleApi(() => {
    assertLocalSettingsAccess(request);
    return getProviderSettings();
  });
}

export function PUT(request: Request) {
  return handleApi(async () => {
    assertLocalSettingsAccess(request);
    const input = await readJsonBody(request, z.unknown());
    const settings = saveProviderSettings(input);
    return {
      settings,
      restartRequired: true,
      message: "设置已写入 .env.local，请重启开发服务后生效。",
    };
  });
}
