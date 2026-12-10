import { handleApi, readJsonBody } from "@/server/http";
import { testProviderSettings } from "@/server/settings/service";
import { assertLocalSettingsAccess } from "@/server/settings/access";
import { z } from "zod";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return handleApi(async () => {
    assertLocalSettingsAccess(request);
    const input = await readJsonBody(request, z.unknown());
    return testProviderSettings(input);
  });
}
