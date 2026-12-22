import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/speech/realtime/sessions/route";

const interviewId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";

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
  it("手动模式尚未实现时明确拒绝，不静默降级为 auto", async () => {
    const response = await postRealtimeSession({
      interviewId,
      inputMode: "manual",
    });

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "VOICE_SESSION_INVALID",
        message: "手动实时语音输入尚未启用",
      },
    });
  });
});
