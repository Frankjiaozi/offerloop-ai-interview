import { getDashboard } from "@/server/dashboard/service";
import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handleApi(() => getDashboard(getReadyDatabase()));
}
