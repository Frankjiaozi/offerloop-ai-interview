import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { InterviewMessage } from "@/contracts/interview";
import { InterviewComposer } from "@/components/interview/interview-composer";
import { InterviewMessageList } from "@/components/interview/interview-message-list";
import type { RealtimeInterviewVoiceController } from "@/components/interview/use-realtime-interview-voice";
import { ScoreRing } from "@/components/score-ring";
import { isImeComposing } from "@/lib/keyboard";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
  pendingAnswerKey,
} from "@/lib/pending-answer";
import { roles } from "@/server/seed-data/roles";

describe("前端基础展示组件", () => {
  it("分数环能够渲染整数分数和语义标签", () => {
    const html = renderToStaticMarkup(
      <ScoreRing score={86.7} label="综合能力" />,
    );
    expect(html).toContain("87");
    expect(html).toContain("综合能力");
    expect(html).toContain("aria-label");
  });

  it("四个岗位具有面向学生的稳定名称", () => {
    expect(roles).toHaveLength(4);
    expect(roles.map((role) => role.name)).toContain("Java 后端工程师");
  });

  it("中文输入法组合态不会触发发送或搜索", () => {
    expect(isImeComposing({ nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ keyCode: 229 })).toBe(true);
    expect(isImeComposing({ nativeEvent: { isComposing: false } })).toBe(false);
  });

  it("失败重试复用同一回答幂等键，成功后清理", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };
    const first = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-1",
    );
    const retry = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-2",
    );

    expect(first).toBe("id-1");
    expect(retry).toBe("id-1");
    clearPendingAnswerId(storage, "session-1");
    expect(values.has(pendingAnswerKey("session-1"))).toBe(false);
  });

  it("面试消息流独立渲染回答、追问和等待状态", () => {
    const messages: InterviewMessage[] = [
      {
        id: "message-1",
        sessionId: "session-1",
        role: "candidate",
        content: "我先说明结论。",
        inputMode: "voice",
        questionId: "question-1",
        isFollowUp: false,
        sequenceNo: 2,
        clientMessageId: "client-message-1",
        createdAt: "2026-12-10T00:00:00.000Z",
      },
      {
        id: "message-2",
        sessionId: "session-1",
        role: "interviewer",
        content: "请再补充一个线上证据。",
        inputMode: null,
        questionId: "question-1",
        isFollowUp: true,
        sequenceNo: 3,
        clientMessageId: null,
        createdAt: "2026-12-10T00:00:01.000Z",
      },
    ];

    const html = renderToStaticMarkup(
      <InterviewMessageList messages={messages} sending />,
    );

    expect(html).toContain("语音转写");
    expect(html).toContain("追问");
    expect(html).toContain("正在结合你的回答");
    expect(html).not.toContain('aria-label="朗读这条消息"');
  });

  it("面试输入区提供文字发送和实时语音入口", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "disconnected",
      connected: false,
      botSpeaking: false,
      userSpeaking: false,
      submitting: false,
      interimTranscript: "",
      speechError: null,
      sessionConflict: null,
      pendingRetry: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input="准备发送的回答"
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain('aria-label="面试回答"');
    expect(html).toContain('aria-label="开始实时语音面试"');
    expect(html).not.toContain('aria-label="开始录音"');
    expect(html).toContain('aria-label="发送回答"');
  });
});
