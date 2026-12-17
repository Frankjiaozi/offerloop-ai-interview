import { afterEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  interview: {
    id: "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    durationMinutes: 30,
    status: "in_progress" as "in_progress" | "completed",
  },
}));

vi.mock("@/server/db/runtime", () => ({
  getReadyDatabase: () => ({}),
}));

vi.mock("@/server/repositories/session-repository", () => ({
  findSessionById: () => repository.interview,
}));

import {
  createRealtimeVoiceSession,
  proxyRealtimeVoiceIce,
  proxyRealtimeVoiceOffer,
  releaseRealtimeVoiceSession,
  resetRealtimeVoiceSessionsForTests,
} from "@/server/speech/realtime-sessions";

describe("实时语音会话生命周期", () => {
  afterEach(() => {
    resetRealtimeVoiceSessionsForTests();
    vi.restoreAllMocks();
    repository.interview.status = "in_progress";
  });

  it("同一面试只保留一个活跃会话，释放后才允许重建", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 204 }),
    );
    const first = createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    expect(first).toMatchObject({
      interviewId: repository.interview.id,
      transport: "small-webrtc",
      offerUrl: `/api/speech/realtime/sessions/${first.sessionId}/offer`,
    });

    expect(() =>
      createRealtimeVoiceSession({ interviewId: repository.interview.id }),
    ).toThrow("已有活跃的实时语音会话");

    await releaseRealtimeVoiceSession(first.sessionId);
    const second = createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    expect(second.sessionId).not.toBe(first.sessionId);
  });

  it("offer 只会转发给网关，ICE 必须属于同一会话的 pc_id", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        sdp: "v=0",
        type: "answer",
        pc_id: "pc-session-1",
      }),
    );
    const session = createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    await proxyRealtimeVoiceOffer(session.sessionId, {
      sdp: "v=0",
      type: "offer",
    });

    const forwarded = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body),
    ) as { request_data: { offerloopSessionId: string } };
    expect(forwarded.request_data.offerloopSessionId).toBe(session.sessionId);
    await expect(
      proxyRealtimeVoiceIce(session.sessionId, {
        pc_id: "other-pc",
        candidates: [
          {
            candidate: "candidate:1 1 udp 1 127.0.0.1 5000 typ host",
            sdp_mid: "0",
            sdp_mline_index: 0,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "VOICE_ICE_INVALID", status: 422 });
  });

  it("面试结束后拒绝创建新的语音会话", () => {
    repository.interview.status = "completed";
    expect(() =>
      createRealtimeVoiceSession({ interviewId: repository.interview.id }),
    ).toThrow("面试已结束");
  });
});
