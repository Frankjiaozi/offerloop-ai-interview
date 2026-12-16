import { describe, expect, it } from "vitest";
import {
  getVoiceGatewayOfferUrl,
  parseVoiceUserTurnMessage,
  readRealtimeVoiceError,
  VOICE_USER_TURN_MESSAGE,
} from "@/lib/realtime-voice";

describe("实时语音网关消息", () => {
  it("从显式配置生成同源之外的网关 offer 地址", () => {
    expect(getVoiceGatewayOfferUrl("http://localhost:7860/")).toBe(
      "http://localhost:7860/api/offer",
    );
  });

  it("只接受完整且非空的用户最终转写", () => {
    expect(
      parseVoiceUserTurnMessage({
        type: VOICE_USER_TURN_MESSAGE,
        turnId: "voice-1",
        text: " 我会先从唯一键保证幂等。 ",
      }),
    ).toEqual({
      turnId: "voice-1",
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
        turnId: "voice-1",
        text: "测试",
      }),
    ).toBeNull();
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
});
