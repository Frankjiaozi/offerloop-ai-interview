import { describe, expect, it } from "vitest";
import { buildOpenApiDocument } from "@/server/openapi/document";

describe("OpenAPI 文档", () => {
  it("聚合全部领域路径并从共享契约生成组件", () => {
    const document = buildOpenApiDocument();

    expect(Object.keys(document.paths)).toEqual([
      "/api/health",
      "/api/roles",
      "/api/dashboard",
      "/api/interviews",
      "/api/interviews/{id}",
      "/api/interviews/{id}/answers",
      "/api/interviews/{id}/finish",
      "/api/interviews/{id}/report",
      "/api/knowledge/search",
      "/api/settings",
      "/api/settings/test",
      "/api/speech/realtime/sessions",
      "/api/speech/realtime/sessions/{sessionId}/offer",
      "/api/speech/realtime/sessions/{sessionId}",
      "/api/speech/settings",
      "/api/speech/settings/test",
      "/api/speech/transcribe",
    ]);
    expect(document.components.schemas.InterviewSession).toBeDefined();
    expect(document.components.schemas.KnowledgeSnippet).toBeDefined();
    expect(document.components.schemas.InterviewReport).toBeDefined();
    expect(document.components.schemas.RealtimeVoiceOfferRequest).toBeDefined();
    expect(document.components.schemas.RealtimeVoiceOfferResponse).toBeDefined();
    expect(
      document.components.schemas.RealtimeVoicePlaybackEvent,
    ).toBeDefined();
    expect(
      document.paths["/api/speech/transcribe"].post.deprecated,
    ).toBe(true);
    expect(document["x-contract-source"]).toBe("src/contracts/*.ts");
  });
});
