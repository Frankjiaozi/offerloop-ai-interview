import { handleApi } from "@/server/http";
import { buildOpenApiDocument } from "@/server/openapi/document";

export const dynamic = "force-dynamic";

export function GET() {
  return handleApi(buildOpenApiDocument);
}
