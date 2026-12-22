import { describe, expect, it } from "vitest";
import {
  applyVoiceTranscriptResult,
  buildVoicePauseInterviewMessage,
  buildVoicePauseTurnMessage,
  buildVoiceSpeakMessage,
  clearStoredVoiceSession,
  createEmptyVoiceTranscriptAccumulator,
  isOversizedVoiceUserTurnMessage,
  mergeVoiceTranscriptIntoDraft,
  noteVoiceTranscriptBoundary,
  parseRealtimeVoicePlaybackEvent,
  parseVoiceUserTurnMessage,
  readRealtimeVoiceError,
  readStoredVoiceSession,
  VOICE_USER_TURN_MESSAGE,
  VOICE_PAUSE_INTERVIEW_MESSAGE,
  VOICE_PAUSE_TURN_MESSAGE,
  writeStoredVoiceSession,
} from "@/lib/realtime-voice";

describe("实时语音网关消息", () => {
  it("只接受完整且非空的用户最终转写", () => {
    const turnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    expect(
      parseVoiceUserTurnMessage({
        type: VOICE_USER_TURN_MESSAGE,
        turnId,
        text: " 我会先从唯一键保证幂等。 ",
      }),
    ).toEqual({
      type: VOICE_USER_TURN_MESSAGE,
      turnId,
      text: "我会先从唯一键保证幂等。",
    });

    expect(
      parseVoiceUserTurnMessage({
        type: VOICE_USER_TURN_MESSAGE,
        turnId: "",
        text: "测试",
      }),
    ).toBeNull();
    expect(
      parseVoiceUserTurnMessage({
        type: "server-message",
        turnId,
        text: "测试",
      }),
    ).toBeNull();
  });

  it("解析播报终态并保留 utteranceId 关联", () => {
    expect(
      parseRealtimeVoicePlaybackEvent({
        type: "offerloop.playback",
        utteranceId: "message-1",
        replyToTurnId: "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2",
        state: "interrupted",
        reason: "user-speech",
      }),
    ).toMatchObject({
      utteranceId: "message-1",
      state: "interrupted",
      reason: "user-speech",
    });
    expect(
      parseRealtimeVoicePlaybackEvent({
        type: "offerloop.playback",
        utteranceId: "message-1",
        state: "interrupted",
        reason: "session-paused",
      }),
    ).toMatchObject({ reason: "session-paused" });
  });

  it("实时转写增量写入草稿时不会覆盖键盘修改", () => {
    expect(
      mergeVoiceTranscriptIntoDraft("", "", "我会先说明幂等边界。"),
    ).toBe("我会先说明幂等边界。");
    expect(
      mergeVoiceTranscriptIntoDraft(
        "我会先说明",
        "我会先说明",
        "我会先说明幂等边界。",
      ),
    ).toBe("我会先说明幂等边界。");
    expect(
      mergeVoiceTranscriptIntoDraft(
        "重点：我会先说明",
        "我会先说明",
        "我会先说明幂等边界。",
      ),
    ).toBe("重点：我会先说明幂等边界。");
    expect(
      mergeVoiceTranscriptIntoDraft(
        "我的重点：我会先说明幂等边界。",
        "我会先说明幂等边界。",
        "我会先说明幂等边界。再补充事务设计。",
      ),
    ).toBe("我的重点：我会先说明幂等边界。再补充事务设计。");
  });

  it("语音停顿后累计多句内容，不再用后一句覆盖前一句", () => {
    let state = createEmptyVoiceTranscriptAccumulator();

    const first = applyVoiceTranscriptResult(state, "好的", false);
    state = first.state;
    expect(first.next).toBe("好的");

    state = noteVoiceTranscriptBoundary(state);
    const second = applyVoiceTranscriptResult(
      state,
      "我会先说明幂等边界",
      false,
    );
    state = second.state;
    expect(second.previous).toBe("好的");
    expect(second.next).toBe("好的\n我会先说明幂等边界");

    const completed = applyVoiceTranscriptResult(
      state,
      "我会先说明幂等边界。",
      true,
    );
    state = completed.state;
    expect(completed.next).toBe("好的\n我会先说明幂等边界。");

    const third = applyVoiceTranscriptResult(
      state,
      "然后补充事务设计。",
      false,
    );
    expect(third.next).toBe(
      "好的\n我会先说明幂等边界。\n然后补充事务设计。",
    );
  });

  it("同一句识别纠错不会残留旧文本，停顿后继续说也不会重复前缀", () => {
    let state = applyVoiceTranscriptResult(
      createEmptyVoiceTranscriptAccumulator(),
      "我要",
      false,
    ).state;
    const corrected = applyVoiceTranscriptResult(state, "我会", false);
    state = corrected.state;
    expect(corrected.next).toBe("我会");

    state = noteVoiceTranscriptBoundary(state);
    const continued = applyVoiceTranscriptResult(
      state,
      "我会继续说明。",
      false,
    );
    expect(continued.previous).toBe("我会");
    expect(continued.next).toBe("我会继续说明。");
  });

  it("多段累计结果写入可编辑草稿后保留开头键盘修改", () => {
    let state = createEmptyVoiceTranscriptAccumulator();
    let draft = "";

    const record = (text: string, final = false) => {
      const update = applyVoiceTranscriptResult(state, text, final);
      state = update.state;
      draft = mergeVoiceTranscriptIntoDraft(
        draft,
        update.previous,
        update.next,
      );
    };

    record("好的");
    state = noteVoiceTranscriptBoundary(state);
    record("我会说明幂等边界");
    draft = `重点：${draft}`;
    record("我会说明幂等边界。", true);
    record("最后补充事务设计。");

    expect(draft).toBe(
      "重点：好的\n我会说明幂等边界。\n最后补充事务设计。",
    );
  });

  it("暂停消息按契约区分停顿自动提交和暂停整场面试", () => {
    expect(buildVoicePauseTurnMessage(true)).toEqual({
      type: VOICE_PAUSE_TURN_MESSAGE,
      data: { paused: true },
    });
    expect(buildVoicePauseInterviewMessage(false)).toEqual({
      type: VOICE_PAUSE_INTERVIEW_MESSAGE,
      data: { paused: false },
    });
  });

  it("识别旧网关可能发出的超长 user-turn，供界面明确提示", () => {
    const turnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    expect(
      isOversizedVoiceUserTurnMessage({
        type: VOICE_USER_TURN_MESSAGE,
        turnId,
        text: "a".repeat(5001),
      }),
    ).toBe(true);
    expect(
      isOversizedVoiceUserTurnMessage({
        type: VOICE_USER_TURN_MESSAGE,
        turnId,
        text: "a".repeat(5000),
      }),
    ).toBe(false);
  });

  it("从不同错误形态提取可展示消息且不回显对象原文", () => {
    expect(readRealtimeVoiceError(new Error("连接被拒绝"))).toBe(
      "连接被拒绝",
    );
    expect(
      readRealtimeVoiceError({ data: { message: "麦克风不可用" } }),
    ).toBe("麦克风不可用");
    expect(readRealtimeVoiceError({}, "默认错误")).toBe("默认错误");
  });

  it("播报消息始终携带冻结契约要求的字段", () => {
    const turnId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    expect(
      buildVoiceSpeakMessage({
        utteranceId: "interviewer-message-1",
        replyToTurnId: turnId,
        text: "请继续说明。",
      }),
    ).toEqual({
      type: "offerloop.speak",
      data: {
        utteranceId: "interviewer-message-1",
        replyToTurnId: turnId,
        text: "请继续说明。",
      },
    });
    expect(
      buildVoiceSpeakMessage({
        utteranceId: "interviewer-message-1",
        replyToTurnId: "voice-1",
        text: "请继续说明。",
      }),
    ).toBeNull();
  });

  it("只复用同一场面试且尚未过期的会话", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    };
    const interviewId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    const sessionId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";
    const session = {
      sessionId,
      interviewId,
      transport: "small-webrtc" as const,
      inputMode: "auto" as const,
      offerUrl: `/api/speech/realtime/sessions/${sessionId}/offer`,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    writeStoredVoiceSession(storage, session);
    expect(readStoredVoiceSession(storage, interviewId)).toEqual(session);
    expect(
      readStoredVoiceSession(
        storage,
        "19d9c65d-e236-4d2e-a9c4-49b3019ffd84",
      ),
    ).toBeNull();
    clearStoredVoiceSession(storage, interviewId);
    expect(readStoredVoiceSession(storage, interviewId)).toBeNull();
  });

  it("旧存储会话缺少 inputMode 时继续按 auto 复用", () => {
    const interviewId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
    const sessionId = "2f3cb13c-8fc4-41e2-8f16-3e1d420e1c06";
    const storage = new Map<string, string>();
    storage.set(
      `offerloop:voice-session:${interviewId}`,
      JSON.stringify({
        sessionId,
        interviewId,
        transport: "small-webrtc",
        offerUrl: `/api/speech/realtime/sessions/${sessionId}/offer`,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    );

    expect(
      readStoredVoiceSession(
        {
          getItem: (key) => storage.get(key) ?? null,
        },
        interviewId,
      ),
    ).toMatchObject({
      sessionId,
      inputMode: "auto",
    });
  });
});
