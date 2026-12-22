import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RealtimeVoiceSessionSchema } from "@/contracts/speech";
import { resetRealtimeVoiceSessionsForTests } from "@/server/speech/realtime-sessions";

const interviewId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";
const repository = vi.hoisted(() => ({
  interview: {
    id: "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06",
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    durationMinutes: 30,
    pausedAt: null as string | null,
    pausedDurationMs: 0,
    status: "in_progress" as const,
  },
}));

vi.mock("@/server/db/runtime", () => ({
  getReadyDatabase: () => ({}),
}));

vi.mock("@/server/repositories/session-repository", () => ({
  findSessionById: () => repository.interview,
}));

import { POST } from "@/app/api/speech/realtime/sessions/route";

function postRealtimeSession(body: object) {
  return POST(
    new Request("http://localhost/api/speech/realtime/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/speech/realtime/sessions", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ status: "ready" }),
    );
  });

  afterEach(() => {
    resetRealtimeVoiceSessionsForTests();
    vi.restoreAllMocks();
  });

  it("手动模式实现后返回实际选择的 inputMode，不再使用过渡拒绝", async () => {
    const response = await postRealtimeSession({
      interviewId,
      inputMode: "manual",
    });

    expect(response.status).toBe(201);
    expect(
      RealtimeVoiceSessionSchema.parse(await response.json()).inputMode,
    ).toBe("manual");
  });

  it("非法 inputMode 返回 422 VOICE_SESSION_INVALID", async () => {
    const response = await postRealtimeSession({
      interviewId,
      inputMode: "push-to-talk",
    });

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "VOICE_SESSION_INVALID",
      },
    });
  });
});
