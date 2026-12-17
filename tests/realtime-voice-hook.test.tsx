// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeSdk = vi.hoisted(() => ({
  instances: [] as Array<{
    callbacks: Record<string, (...args: unknown[]) => void>;
    connected: boolean;
    sent: Array<{ type: string; data: unknown }>;
    endpoint?: string;
  }>,
}));

const speechApiMock = vi.hoisted(() => ({
  createRealtimeVoiceSession: vi.fn(),
  releaseRealtimeVoiceSession: vi.fn(),
}));

vi.mock("@pipecat-ai/client-js", () => {
  class FakePipecatClient {
    callbacks: Record<string, (...args: unknown[]) => void>;
    connected = false;
    selectedMic = {};
    selectedSpeaker = {};
    sent: Array<{ type: string; data: unknown }> = [];
    endpoint?: string;

    constructor(options: {
      callbacks: Record<string, (...args: unknown[]) => void>;
    }) {
      this.callbacks = options.callbacks;
      fakeSdk.instances.push(this);
    }

    async initDevices() {}

    async getAllMics() {
      return [];
    }

    async getAllSpeakers() {
      return [];
    }

    async connect(options: {
      webrtcRequestParams?: { endpoint?: string };
    }) {
      this.endpoint = options.webrtcRequestParams?.endpoint;
      this.connected = true;
      this.callbacks.onConnected?.();
      this.callbacks.onBotReady?.();
    }

    async disconnect() {
      this.connected = false;
    }

    sendClientMessage(type: string, data: unknown) {
      this.sent.push({ type, data });
    }

    updateMic() {}

    updateSpeaker() {}
  }
  return { PipecatClient: FakePipecatClient };
});

vi.mock("@pipecat-ai/small-webrtc-transport", () => ({
  SmallWebRTCTransport: class {},
}));

vi.mock("@/lib/api/speech", () => ({
  speechApi: speechApiMock,
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn() },
}));

import { useRealtimeInterviewVoice } from "@/components/interview/use-realtime-interview-voice";

const interviewId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
const turnId = "cfd09030-bd49-48f5-85bd-7fa8b3d9f7ea";
const sessionId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";

function session() {
  return {
    sessionId,
    interviewId,
    transport: "small-webrtc" as const,
    offerUrl: `/api/speech/realtime/sessions/${sessionId}/offer`,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
}

describe("实时语音 UI 集成", () => {
  beforeEach(() => {
    fakeSdk.instances.length = 0;
    window.sessionStorage.clear();
    speechApiMock.createRealtimeVoiceSession.mockReset().mockResolvedValue(session());
    speechApiMock.releaseRealtimeVoiceSession.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("连接后播报开场白，并按 turnId 关联回答播报和打断状态", async () => {
    const onFinalTranscript = vi.fn().mockResolvedValue({
      speak: {
        utteranceId: "reply-message",
        text: "请继续说明。",
      },
      retryable: false,
      errorMessage: null,
    });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: {
          id: "opening-message",
          text: "请先介绍一下你的项目。",
        },
        onFinalTranscript,
      }),
    );

    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];
    expect(client.endpoint).toBe(session().offerUrl);
    expect(client.sent[0]).toEqual({
      type: "offerloop.speak",
      data: { utteranceId: "opening-message", text: "请先介绍一下你的项目。" },
    });

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.user-turn",
        turnId,
        text: "我会先说明幂等边界。",
      }),
    );
    await waitFor(() =>
      expect(onFinalTranscript).toHaveBeenCalledWith(
        "我会先说明幂等边界。",
        turnId,
      ),
    );
    await waitFor(() =>
      expect(client.sent).toContainEqual({
        type: "offerloop.speak",
        data: {
          utteranceId: "reply-message",
          replyToTurnId: turnId,
          text: "请继续说明。",
        },
      }),
    );

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.playback",
        utteranceId: "reply-message",
        replyToTurnId: turnId,
        state: "started",
      }),
    );
    expect(result.current.botSpeaking).toBe(true);
    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.playback",
        utteranceId: "reply-message",
        replyToTurnId: turnId,
        state: "interrupted",
        reason: "user-speech",
      }),
    );
    expect(result.current.botSpeaking).toBe(false);
  });

  it("回答提交失败后可用同一 turnId 和原文重试", async () => {
    const onFinalTranscript = vi
      .fn()
      .mockResolvedValueOnce({
        speak: null,
        retryable: true,
        errorMessage: "网络中断，请重试。",
      })
      .mockResolvedValueOnce({
        speak: {
          utteranceId: "reply-after-retry",
          text: "重试成功。",
        },
        retryable: false,
        errorMessage: null,
      });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript,
      }),
    );
    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.user-turn",
        turnId,
        text: "需要重试的完整回答。",
      }),
    );
    await waitFor(() => expect(result.current.pendingRetry).toBe(true));
    expect(result.current.speechError).toBe("网络中断，请重试。");

    act(() => result.current.retryFailedTurn());
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(2));
    expect(onFinalTranscript.mock.calls[1]).toEqual([
      "需要重试的完整回答。",
      turnId,
    ]);
    expect(result.current.pendingRetry).toBe(false);
    expect(client.sent).toContainEqual({
      type: "offerloop.speak",
      data: {
        utteranceId: "reply-after-retry",
        replyToTurnId: turnId,
        text: "重试成功。",
      },
    });
  });

  it("旧网关发送超长回答时显示错误而不是静默丢弃", async () => {
    const onFinalTranscript = vi.fn();
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript,
      }),
    );
    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.user-turn",
        turnId,
        text: "a".repeat(5001),
      }),
    );

    expect(onFinalTranscript).not.toHaveBeenCalled();
    expect(result.current.speechError).toContain("超过 5000 字符");
  });
});
