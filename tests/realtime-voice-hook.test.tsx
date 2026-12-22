// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeSdk = vi.hoisted(() => ({
  instances: [] as Array<{
    callbacks: Record<string, (...args: unknown[]) => void>;
    connected: boolean;
    sent: Array<{ type: string; data: unknown }>;
    endpoint?: string;
    micEnabled?: boolean;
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
    micEnabled = false;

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

    enableMic(enabled: boolean) {
      this.micEnabled = enabled;
    }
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
import { writeStoredVoiceSession } from "@/lib/realtime-voice";

const interviewId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
const sessionId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";

function session() {
  return {
    sessionId,
    interviewId,
    transport: "small-webrtc" as const,
    inputMode: "manual" as const,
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

  it("连接后播报开场白，回答完毕以本地 turnId 提交并关联后续播报", async () => {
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
    expect(speechApiMock.createRealtimeVoiceSession).toHaveBeenCalledWith({
      interviewId,
      inputMode: "manual",
    });
    const client = fakeSdk.instances[0];
    expect(client.endpoint).toBe(session().offerUrl);
    expect(client.sent[0]).toEqual({
      type: "offerloop.speak",
      data: { utteranceId: "opening-message", text: "请先介绍一下你的项目。" },
    });
    expect(result.current.botSpeaking).toBe(true);

    await act(async () => result.current.startAnswer());
    act(() =>
      result.current.finishAnswer("我会先说明幂等边界。"),
    );
    await waitFor(() =>
      expect(onFinalTranscript).toHaveBeenCalledWith(
        "我会先说明幂等边界。",
        expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        ),
      ),
    );
    const localTurnId = onFinalTranscript.mock.calls[0][1] as string;
    await waitFor(() =>
      expect(client.sent).toContainEqual({
        type: "offerloop.speak",
        data: {
          utteranceId: "reply-message",
          replyToTurnId: localTurnId,
          text: "请继续说明。",
        },
      }),
    );

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.playback",
        utteranceId: "reply-message",
        replyToTurnId: localTurnId,
        state: "started",
      }),
    );
    expect(result.current.botSpeaking).toBe(true);
    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.playback",
        utteranceId: "reply-message",
        replyToTurnId: localTurnId,
        state: "interrupted",
        reason: "user-speech",
      }),
    );
    expect(result.current.botSpeaking).toBe(false);
  });

  it("面试官回复进入播报队列时立即开始流式展示状态", async () => {
    const onFinalTranscript = vi.fn().mockResolvedValue({
      speak: {
        utteranceId: "streamed-follow-up",
        text: "你刚才提到延迟，能展开说明指标口径吗？",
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

    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("我的回答。"));

    await waitFor(() => expect(result.current.botSpeaking).toBe(true));
    const localTurnId = onFinalTranscript.mock.calls[0][1] as string;
    expect(client.sent).toContainEqual({
      type: "offerloop.speak",
      data: {
        utteranceId: "streamed-follow-up",
        replyToTurnId: localTurnId,
        text: "你刚才提到延迟，能展开说明指标口径吗？",
      },
    });

    act(() =>
      client.callbacks.onServerMessage?.({
        type: "offerloop.playback",
        utteranceId: "streamed-follow-up",
        replyToTurnId: localTurnId,
        state: "completed",
      }),
    );
    expect(result.current.botSpeaking).toBe(false);
  });

  it("暂停整场面试会关闭麦克风，恢复后仍保持关闭直到再次开始回答", async () => {
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript: vi.fn(),
      }),
    );

    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];
    expect(client.micEnabled).toBe(false);
    act(() => result.current.toggleMicrophone());
    expect(client.micEnabled).toBe(true);

    act(() => result.current.pauseInterview());
    expect(client.micEnabled).toBe(false);
    expect(client.sent).toContainEqual({
      type: "offerloop.pause-interview",
      data: { paused: true },
    });

    act(() => result.current.resumeInterview());
    expect(client.micEnabled).toBe(false);
    expect(result.current.microphoneMuted).toBe(true);
    expect(client.sent).toContainEqual({
      type: "offerloop.pause-interview",
      data: { paused: false },
    });

    await act(async () => result.current.startAnswer());
    expect(client.micEnabled).toBe(true);
    expect(result.current.microphoneMuted).toBe(false);
  });

  it("开始回答才开麦，识别内容进入草稿，回答完毕立即提交当前文本", async () => {
    const onVoiceTranscript = vi.fn();
    const onAnswerAccepted = vi.fn();
    const onFinalTranscript = vi.fn().mockResolvedValue({
      speak: {
        utteranceId: "reply-after-manual-finish",
        text: "请继续说明。",
      },
      retryable: false,
      errorMessage: null,
    });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript,
        onVoiceTranscript,
        onAnswerAccepted,
      }),
    );

    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];
    expect(result.current.microphoneMuted).toBe(true);
    expect(client.micEnabled).toBe(false);

    act(() =>
      client.callbacks.onUserTranscript?.({
        text: "麦克风关闭时的内容。",
        final: false,
      }),
    );
    expect(onVoiceTranscript).not.toHaveBeenCalled();

    await act(async () => result.current.startAnswer());
    expect(result.current.microphoneMuted).toBe(false);
    expect(client.micEnabled).toBe(true);

    act(() => {
      client.callbacks.onUserStartedSpeaking?.();
      client.callbacks.onUserTranscript?.({
        text: "我的回答",
        final: false,
      });
      client.callbacks.onUserTranscript?.({
        text: "我的回答，补充完整。",
        final: false,
      });
      client.callbacks.onUserStoppedSpeaking?.();
    });
    expect(onVoiceTranscript).toHaveBeenNthCalledWith(
      1,
      "",
      "我的回答",
    );
    expect(onVoiceTranscript).toHaveBeenNthCalledWith(
      2,
      "我的回答",
      "我的回答，补充完整。",
    );
    act(() =>
      result.current.finishAnswer("我的回答，已用键盘补充完整。"),
    );
    expect(result.current.microphoneMuted).toBe(true);
    expect(client.micEnabled).toBe(false);
    expect(
      client.sent.filter(
        (message) => message.type === "offerloop.pause-turn",
      ),
    ).toHaveLength(0);
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(1));
    expect(onFinalTranscript.mock.calls[0][0]).toBe(
      "我的回答，已用键盘补充完整。",
    );
    await waitFor(() => expect(onAnswerAccepted).toHaveBeenCalledTimes(1));
  });

  it("停顿后先说和后说的内容都会保留，回答完毕提交完整多段文本", async () => {
    const onVoiceTranscript = vi.fn();
    const onFinalTranscript = vi.fn().mockResolvedValue({
      speak: null,
      retryable: false,
      errorMessage: null,
    });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript,
        onVoiceTranscript,
      }),
    );
    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];
    await act(async () => result.current.startAnswer());

    act(() => {
      client.callbacks.onUserStartedSpeaking?.();
      client.callbacks.onUserTranscript?.({
        text: "好的",
        final: false,
      });
      client.callbacks.onUserStoppedSpeaking?.();
      client.callbacks.onUserStartedSpeaking?.();
      client.callbacks.onUserTranscript?.({
        text: "我会先说明幂等边界",
        final: false,
      });
      client.callbacks.onUserStoppedSpeaking?.();
    });

    expect(onVoiceTranscript).toHaveBeenNthCalledWith(1, "", "好的");
    expect(onVoiceTranscript).toHaveBeenNthCalledWith(
      2,
      "好的",
      "好的\n我会先说明幂等边界",
    );

    act(() =>
      result.current.finishAnswer("好的\n我会先说明幂等边界。"),
    );
    await waitFor(() =>
      expect(onFinalTranscript).toHaveBeenCalledWith(
        "好的\n我会先说明幂等边界。",
        expect.any(String),
      ),
    );
  });

  it("未连接时点击开始回答会连接并直接打开麦克风", async () => {
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript: vi.fn(),
      }),
    );

    await act(async () => result.current.startAnswer());

    const client = fakeSdk.instances[0];
    expect(client.connected).toBe(true);
    expect(client.micEnabled).toBe(true);
    expect(result.current.microphoneMuted).toBe(false);
  });

  it("旧 auto 存储会话会先释放，再以 manual 重新创建", async () => {
    const oldSessionId = "5d9f3472-15f1-489f-a2a6-83bb9f243fa8";
    writeStoredVoiceSession(window.sessionStorage, {
      ...session(),
      sessionId: oldSessionId,
      inputMode: "auto",
      offerUrl: `/api/speech/realtime/sessions/${oldSessionId}/offer`,
    });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript: vi.fn(),
      }),
    );

    await act(async () => result.current.connect());

    expect(
      speechApiMock.releaseRealtimeVoiceSession,
    ).toHaveBeenCalledWith(oldSessionId);
    expect(speechApiMock.createRealtimeVoiceSession).toHaveBeenCalledWith({
      interviewId,
      inputMode: "manual",
    });
    expect(fakeSdk.instances[0].endpoint).toBe(session().offerUrl);
  });

  it("服务端把 manual 静默返回为 auto 时明确失败并释放会话", async () => {
    speechApiMock.createRealtimeVoiceSession.mockResolvedValueOnce({
      ...session(),
      inputMode: "auto",
    });
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript: vi.fn(),
      }),
    );

    await act(async () => result.current.connect());

    expect(speechApiMock.releaseRealtimeVoiceSession).toHaveBeenCalledWith(
      sessionId,
    );
    expect(result.current.connected).toBe(false);
    expect(result.current.speechError).toContain("尚未支持手动输入模式");
    expect(fakeSdk.instances).toHaveLength(0);
  });

  it("连接后语音运行时出错可以断开并回到文字回答", async () => {
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript: vi.fn(),
      }),
    );
    await act(async () => result.current.connect());
    const client = fakeSdk.instances[0];

    act(() =>
      client.callbacks.onError?.({
        type: "error",
        data: { message: "语音运行时异常" },
      }),
    );
    expect(result.current.connected).toBe(true);
    expect(result.current.speechError).toBe("语音运行时异常");

    await act(async () => result.current.disconnect());
    expect(result.current.connected).toBe(false);
    expect(result.current.speechError).toBeNull();
    expect(client.micEnabled).toBe(false);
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

    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("需要重试的完整回答。"));
    await waitFor(() => expect(result.current.pendingRetry).toBe(true));
    expect(result.current.speechError).toBe("网络中断，请重试。");
    const localTurnId = onFinalTranscript.mock.calls[0][1] as string;

    act(() => result.current.retryFailedTurn());
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(2));
    expect(onFinalTranscript.mock.calls[1]).toEqual([
      "需要重试的完整回答。",
      localTurnId,
    ]);
    expect(result.current.pendingRetry).toBe(false);
    expect(client.sent).toContainEqual({
      type: "offerloop.speak",
      data: {
        utteranceId: "reply-after-retry",
        replyToTurnId: localTurnId,
        text: "重试成功。",
      },
    });
  });

  it("确定性校验失败后修改草稿，可用新 turnId 重新提交", async () => {
    const onFinalTranscript = vi
      .fn()
      .mockResolvedValueOnce({
        speak: null,
        retryable: false,
        editable: true,
        errorMessage: "回答参数不合法。",
      })
      .mockResolvedValueOnce({
        speak: {
          utteranceId: "reply-after-edit",
          text: "修改后提交成功。",
        },
        retryable: false,
        editable: false,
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
    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("原始回答。"));
    await waitFor(() => expect(result.current.awaitingResubmit).toBe(true));
    expect(result.current.pendingRetry).toBe(false);
    const firstTurnId = onFinalTranscript.mock.calls[0][1] as string;

    act(() => result.current.finishAnswer("修改后的回答。"));
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(2));

    expect(onFinalTranscript.mock.calls[1][0]).toBe("修改后的回答。");
    expect(onFinalTranscript.mock.calls[1][1]).not.toBe(firstTurnId);
    expect(result.current.awaitingResubmit).toBe(false);
  });

  it("确定性校验失败后原文不变时复用原 turnId", async () => {
    const onFinalTranscript = vi
      .fn()
      .mockResolvedValueOnce({
        speak: null,
        retryable: false,
        editable: true,
        errorMessage: "回答参数不合法。",
      })
      .mockResolvedValueOnce({
        speak: null,
        retryable: false,
        editable: false,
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
    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("保持不变的完整回答。"));
    await waitFor(() => expect(result.current.awaitingResubmit).toBe(true));
    const firstTurnId = onFinalTranscript.mock.calls[0][1] as string;

    act(() => result.current.finishAnswer("保持不变的完整回答。"));
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(2));

    expect(onFinalTranscript.mock.calls[1][1]).toBe(firstTurnId);
  });

  it("结果未知后断线重连，仍以同文同 turnId 重试", async () => {
    const onFinalTranscript = vi
      .fn()
      .mockResolvedValueOnce({
        speak: null,
        retryable: true,
        errorMessage: "响应丢失，请重试。",
      })
      .mockResolvedValueOnce({
        speak: null,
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
    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("必须原样重试的回答。"));
    await waitFor(() => expect(result.current.pendingRetry).toBe(true));
    const firstTurnId = onFinalTranscript.mock.calls[0][1] as string;

    act(() => fakeSdk.instances[0].callbacks.onDisconnected?.());
    expect(result.current.connected).toBe(false);
    expect(result.current.pendingRetry).toBe(true);
    await act(async () => result.current.connect());
    expect(result.current.connected).toBe(true);
    expect(result.current.microphoneMuted).toBe(true);

    act(() => result.current.retryFailedTurn());
    await waitFor(() => expect(onFinalTranscript).toHaveBeenCalledTimes(2));

    expect(onFinalTranscript.mock.calls[1]).toEqual([
      "必须原样重试的回答。",
      firstTurnId,
    ]);
  });

  it("本地回答超过契约上限时拒绝提交并保留可编辑草稿", async () => {
    const onFinalTranscript = vi.fn();
    const { result } = renderHook(() =>
      useRealtimeInterviewVoice({
        interviewId,
        initialAssistantMessage: null,
        onFinalTranscript,
      }),
    );
    await act(async () => result.current.connect());

    await act(async () => result.current.startAnswer());
    act(() => result.current.finishAnswer("a".repeat(5001)));

    expect(onFinalTranscript).not.toHaveBeenCalled();
    expect(result.current.speechError).toContain("5000 个字符");
    expect(result.current.microphoneMuted).toBe(false);
  });
});
