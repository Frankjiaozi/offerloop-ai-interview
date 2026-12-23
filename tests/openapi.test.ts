import { describe, expect, it } from "vitest";
import { buildOpenApiDocument } from "@/server/openapi/document";

describe("OpenAPI 文档", () => {
  it("聚合全部领域路径并从共享契约生成组件", () => {
    const document = buildOpenApiDocument();

    expect(Object.keys(document.paths)).toEqual([
      "/api/health",
      "/api/roles",
      "/api/dashboard",
      "/api/materials/import",
      "/api/interviews",
      "/api/interviews/{id}",
      "/api/interviews/{id}/answers",
      "/api/interviews/{id}/finish",
      "/api/interviews/{id}/pause",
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
    expect(document.components.schemas.SetInterviewPausedRequest).toBeDefined();
    expect(document.components.schemas.KnowledgeSnippet).toBeDefined();
    expect(document.components.schemas.InterviewReport).toBeDefined();
    expect(
      document.components.schemas.UpdateProviderSettings,
    ).toMatchObject({
      properties: {
        provider: {
          enum: ["mock", "openai-compatible", "deepseek"],
        },
      },
    });
    expect(document.components.schemas.ProviderSettings).toMatchObject({
      properties: {
        provider: {
          enum: ["mock", "openai-compatible", "deepseek"],
        },
      },
    });
    expect(document.components.schemas.MaterialImportRequest).toMatchObject({
      type: "object",
      required: ["kind", "file"],
      properties: {
        kind: { type: "string", enum: ["resume"] },
        file: { type: "string", format: "binary" },
      },
    });
    expect(
      document.components.schemas.MaterialImportResponse,
    ).toBeDefined();
    const materialImport = document.paths["/api/materials/import"].post;
    expect(
      materialImport.requestBody.content["multipart/form-data"].schema,
    ).toEqual({
      $ref: "#/components/schemas/MaterialImportRequest",
    });
    expect(Object.keys(materialImport.responses)).toEqual([
      "200",
      "413",
      "415",
      "422",
      "500",
      "504",
    ]);
    expect(materialImport.responses["422"].description).toContain(
      "VALIDATION_ERROR",
    );
    expect(materialImport.responses["422"].description).toContain("multipart");
    expect(materialImport.responses["422"].description).toContain(
      "MATERIAL_IMPORT_NO_TEXT_LAYER",
    );
    expect(document.components.schemas.RealtimeVoiceOfferRequest).toBeDefined();
    expect(document.components.schemas.RealtimeVoiceOfferResponse).toBeDefined();
    expect(
      document.components.schemas.RealtimeVoicePlaybackEvent,
    ).toBeDefined();
    expect(
      document.components.schemas.RealtimeVoicePauseMessage,
    ).toBeDefined();
    expect(
      document.components.schemas.RealtimeVoiceSessionRequest,
    ).toMatchObject({
      properties: {
        inputMode: {
          type: "string",
          enum: ["auto", "manual"],
          default: "auto",
        },
      },
    });
    expect(
      document.components.schemas.RealtimeVoiceSession,
    ).toMatchObject({
      properties: {
        inputMode: {
          type: "string",
          enum: ["auto", "manual"],
          default: "auto",
        },
      },
    });
    const playbackSchema = document.components.schemas
      .RealtimeVoicePlaybackEvent as unknown as {
      oneOf: Array<{
        properties: {
          state: { const: string };
          reason?: { enum: string[] };
        };
        required: string[];
      }>;
    };
    const playbackBranches = Object.fromEntries(
      playbackSchema.oneOf.map((branch) => [
        branch.properties.state.const,
        branch,
      ]),
    );
    expect(playbackBranches.started.required).not.toContain("reason");
    expect(playbackBranches.completed.required).not.toContain("reason");
    expect(playbackBranches.interrupted.properties.reason?.enum).toEqual([
      "user-speech",
      "new-turn",
      "session-released",
      "session-expired",
      "connection-lost",
      "session-paused",
    ]);
    expect(playbackBranches.discarded.properties.reason?.enum).toEqual([
      "stale-turn",
      "session-released",
      "session-expired",
      "session-paused",
    ]);
    expect(
      document.paths["/api/speech/transcribe"].post.deprecated,
    ).toBe(true);
    expect(document["x-contract-source"]).toBe("src/contracts/*.ts");
  });
});
