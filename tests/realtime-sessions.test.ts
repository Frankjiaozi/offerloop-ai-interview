import { afterEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  interview: {
    id: "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    durationMinutes: 30,
    pausedAt: null as string | null,
    pausedDurationMs: 0,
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
  releaseRealtimeVoiceSessionForInterview,
  resetRealtimeVoiceSessionsForTests,
  syncRealtimeVoiceSessionForInterview,
} from "@/server/speech/realtime-sessions";

function requestUrl(input: RequestInfo | URL) {
  return String(input);
}

function mockReadyGateway() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    if (requestUrl(input).endsWith("/internal/ready")) {
      return Response.json({ status: "ready" });
    }
    return new Response(null, { status: 204 });
  });
}

describe("实时语音会话生命周期", () => {
  afterEach(() => {
    resetRealtimeVoiceSessionsForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
    repository.interview.status = "in_progress";
    repository.interview.startedAt = new Date(
      Date.now() - 5 * 60_000,
    ).toISOString();
    repository.interview.pausedAt = null;
    repository.interview.pausedDurationMs = 0;
  });

  it("同一面试只保留一个活跃会话，释放后才允许重建", async () => {
    mockReadyGateway();
    const first = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    expect(first).toMatchObject({
      interviewId: repository.interview.id,
      inputMode: "auto",
      transport: "small-webrtc",
      offerUrl: `/api/speech/realtime/sessions/${first.sessionId}/offer`,
    });

    await expect(
      createRealtimeVoiceSession({ interviewId: repository.interview.id }),
    ).rejects.toThrow("已有活跃的实时语音会话");

    await releaseRealtimeVoiceSession(first.sessionId);
    const second = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    expect(second.sessionId).not.toBe(first.sessionId);
  });

  it.each([
    ["auto", "manual"],
    ["manual", "auto"],
  ])("活跃的 %s 会话不能被创建为 %s 模式", async (activeMode, nextMode) => {
    mockReadyGateway();
    await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
      inputMode: activeMode,
    });

    await expect(
      createRealtimeVoiceSession({
        interviewId: repository.interview.id,
        inputMode: nextMode,
      }),
    ).rejects.toMatchObject({
      code: "VOICE_SESSION_ACTIVE",
      status: 409,
    });
  });

  it("手动模式随会话保存并在每次 offer 中保持不变", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        if (requestUrl(input).endsWith("/internal/ready")) {
          return Response.json({ status: "ready" });
        }
        return Response.json({
          sdp: "v=0",
          type: "answer",
          pc_id: "pc-manual-session",
        });
      });
    const session = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
      inputMode: "manual",
    });

    expect(session.inputMode).toBe("manual");
    await proxyRealtimeVoiceOffer(session.sessionId, {
      sdp: "v=0",
      type: "offer",
    });
    await proxyRealtimeVoiceOffer(session.sessionId, {
      sdp: "v=0",
      type: "offer",
      restart_pc: true,
    });

    const forwarded = fetchMock.mock.calls
      .filter(([input]) => requestUrl(input).endsWith("/api/offer"))
      .map(([, init]) => JSON.parse(String(init?.body)));
    expect(forwarded).toHaveLength(2);
    for (const offer of forwarded) {
      expect(offer.request_data).toEqual({
        offerloopSessionId: session.sessionId,
        inputMode: "manual",
      });
    }
  });

  it("网关未配置时在创建会话阶段返回 503 SPEECH_NOT_CONFIGURED", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 503 }),
    );
    await expect(
      createRealtimeVoiceSession({ interviewId: repository.interview.id }),
    ).rejects.toMatchObject({
      code: "SPEECH_NOT_CONFIGURED",
      status: 503,
    });
  });

  it("offer 只会转发给网关，ICE 必须属于同一会话的 pc_id", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        if (requestUrl(input).endsWith("/internal/ready")) {
          return Response.json({ status: "ready" });
        }
        return Response.json({
          sdp: "v=0",
          type: "answer",
          pc_id: "pc-session-1",
        });
      });
    const session = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    await proxyRealtimeVoiceOffer(session.sessionId, {
      sdp: "v=0",
      type: "offer",
    });

    const offerCall = fetchMock.mock.calls.find(([input]) =>
      requestUrl(input).endsWith("/api/offer"),
    );
    const forwarded = JSON.parse(String(offerCall?.[1]?.body)) as {
      request_data: { offerloopSessionId: string; inputMode: string };
    };
    expect(forwarded.request_data.offerloopSessionId).toBe(session.sessionId);
    expect(forwarded.request_data.inputMode).toBe("auto");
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

  it("offer 代理把网关的 503 映射为 SPEECH_NOT_CONFIGURED", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (requestUrl(input).endsWith("/internal/ready")) {
        return Response.json({ status: "ready" });
      }
      return new Response(null, { status: 503 });
    });
    const session = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    await expect(
      proxyRealtimeVoiceOffer(session.sessionId, {
        sdp: "v=0",
        type: "offer",
      }),
    ).rejects.toMatchObject({
      code: "SPEECH_NOT_CONFIGURED",
      status: 503,
    });
  });

  it("面试结束后拒绝创建新的语音会话", async () => {
    mockReadyGateway();
    repository.interview.status = "completed";
    await expect(
      createRealtimeVoiceSession({ interviewId: repository.interview.id }),
    ).rejects.toThrow("面试已结束");
  });

  it("长时间暂停会顺延实时语音会话截止时间，不会被原始开始时间误判为已结束", async () => {
    mockReadyGateway();
    repository.interview.startedAt = new Date(
      Date.now() - 90 * 60_000,
    ).toISOString();
    repository.interview.pausedDurationMs = 70 * 60_000;

    const session = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });

    expect(Date.parse(session.expiresAt)).toBeGreaterThan(Date.now());
  });

  it("已有实时语音会话在长暂停期间保持有效，恢复后续期并可复用", async () => {
    vi.useFakeTimers();
    const startedAtMs = new Date("2026-12-22T08:00:00.000Z").getTime() - 29 * 60_000;
    vi.setSystemTime(startedAtMs + 29 * 60_000);
    repository.interview.startedAt = new Date(startedAtMs).toISOString();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (requestUrl(input).endsWith("/internal/ready")) {
        return Response.json({ status: "ready" });
      }
      if (requestUrl(input).endsWith("/close")) {
        return new Response(null, { status: 204 });
      }
      return Response.json({
        sdp: "v=0",
        type: "answer",
        pc_id: "pc-resumed-session",
      });
    });
    const session = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });
    const originalDeadline = Date.parse(session.expiresAt);

    const pausedAt = new Date(Date.now()).toISOString();
    repository.interview.pausedAt = pausedAt;
    syncRealtimeVoiceSessionForInterview({
      id: repository.interview.id,
      status: "in_progress",
      pausedAt,
      deadlineAt: new Date(originalDeadline).toISOString(),
    });
    await vi.advanceTimersByTimeAsync(20 * 60_000);

    repository.interview.pausedAt = null;
    repository.interview.pausedDurationMs = 20 * 60_000;
    const resumedDeadline = new Date(originalDeadline + 20 * 60_000).toISOString();
    syncRealtimeVoiceSessionForInterview({
      id: repository.interview.id,
      status: "in_progress",
      pausedAt: null,
      deadlineAt: resumedDeadline,
    });

    await expect(
      proxyRealtimeVoiceOffer(session.sessionId, {
        sdp: "v=0",
        type: "offer",
      }),
    ).resolves.toEqual({
      sdp: "v=0",
      type: "answer",
      pc_id: "pc-resumed-session",
    });
  });

  it("结束面试的后台释放不会等待慢网关", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (requestUrl(input).endsWith("/internal/ready")) {
        return Response.json({ status: "ready" });
      }
      if (requestUrl(input).endsWith("/close")) {
        return await new Promise<Response>(() => undefined);
      }
      return new Response(null, { status: 204 });
    });
    const first = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });

    releaseRealtimeVoiceSessionForInterview(repository.interview.id);
    const second = await createRealtimeVoiceSession({
      interviewId: repository.interview.id,
    });

    expect(second.sessionId).not.toBe(first.sessionId);
  });
});
