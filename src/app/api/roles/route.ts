import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";
import { listRoles } from "@/server/repositories/role-repository";

export const dynamic = "force-dynamic";

export function GET() {
  return handleApi(() => listRoles(getReadyDatabase()));
}
