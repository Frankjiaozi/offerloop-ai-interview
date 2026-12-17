import { describe, expect, it } from "vitest";
import {
  recognizeAliyunSpeech,
  validateAliyunWav,
} from "@/server/speech/aliyun";
import {
  downsampleTo16k,
  encodePcmWav,
  mergeAudioChunks,
} from "@/lib/audio-wav";
import { choosePreferredMicrophone } from "@/lib/microphone";
import { POST as transcribeRoute } from "@/app/api/speech/transcribe/route";

const config = {
  regionId: "cn-shanghai" as const,
  appKey: "test-app-key",
  accessKeyId: "test-access-key-id",
  accessKeySecret: "test-access-key-secret",
};

function createWav(durationMs = 1_000, sampleRate = 16_000) {
  const samples = Math.round((sampleRate * durationMs) / 1000);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples * 2, true);
  return new Uint8Array(buffer);
}

describe("阿里云一句话识别", () => {
  it("默认优先选择 Realtek 麦克风阵列", () => {
    const preferred = choosePreferredMicrophone([
      {
        deviceId: "virtual",
        label: "麦克风阵列 (网易虚拟音频设备)",
      },
      { deviceId: "iruin", label: "麦克风 (Iriun Webcam)" },
      {
        deviceId: "realtek",
        label: "麦克风阵列 (Realtek(R) Audio)",
      },
      {
        deviceId: "realtek-default",
        label: "默认值 - 麦克风阵列 (Realtek(R) Audio)",
      },
    ]);
    expect(preferred?.deviceId).toBe("realtek");
  });

  it("浏览器录音可合成为服务端要求的 16 kHz 单声道 WAV", async () => {
    const sourceRate = 48_000;
    const source = new Float32Array(sourceRate);
    const merged = mergeAudioChunks([
      source.subarray(0, 24_000),
      source.subarray(24_000),
    ]);
    const resampled = downsampleTo16k(merged, sourceRate);
    expect(resampled).toHaveLength(16_000);
    const blob = encodePcmWav(resampled, 16_000);
    expect(blob.type).toBe("audio/wav");
    const audio = new Uint8Array(await blob.arrayBuffer());
    expect(validateAliyunWav(audio)).toBe(1_000);
  });

  it("校验 16 kHz、16 bit、单声道 WAV", () => {
    expect(validateAliyunWav(createWav(1_200))).toBe(1_200);
  });

  it("拒绝非 16 kHz 音频", () => {
    expect(() => validateAliyunWav(createWav(1_000, 48_000))).toThrow(
      "16 kHz",
    );
  });

  it("拒绝伪造 byteRate 或 blockAlign 的 WAV 头", () => {
    const forgedByteRate = createWav();
    new DataView(
      forgedByteRate.buffer,
      forgedByteRate.byteOffset,
      forgedByteRate.byteLength,
    ).setUint32(28, 2_000_000, true);
    expect(() => validateAliyunWav(forgedByteRate)).toThrow("16 kHz");

    const forgedBlockAlign = createWav();
    new DataView(
      forgedBlockAlign.buffer,
      forgedBlockAlign.byteOffset,
      forgedBlockAlign.byteLength,
    ).setUint16(32, 4, true);
    expect(() => validateAliyunWav(forgedBlockAlign)).toThrow("16 kHz");
  });

  it("通过服务端 Token 调用官方一句话识别接口", async () => {
    const calls: Array<{
      url: RequestInfo | URL;
      init?: RequestInit;
    }> = [];
    const fetchMock: typeof fetch = async (url, init) => {
      calls.push({ url, init });
      return (
        new Response(
          JSON.stringify({
            task_id: "task-1",
            result: "我会先说明结论。",
            status: 20_000_000,
            message: "SUCCESS",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        )
      );
    };
    const result = await recognizeAliyunSpeech(createWav(), config, {
      getToken: async () => "nls-token",
      fetch: fetchMock,
    });

    expect(result).toMatchObject({
      provider: "aliyun",
      text: "我会先说明结论。",
      taskId: "task-1",
      durationMs: 1_000,
    });
    expect(calls).toHaveLength(1);
    expect(String(calls[0].url)).toContain(
      "nls-gateway-cn-shanghai.aliyuncs.com/stream/v1/asr",
    );
    expect(String(calls[0].url)).toContain("format=wav");
    expect(String(calls[0].url)).toContain("sample_rate=16000");
    expect(
      (calls[0].init?.headers as Record<string, string>)["X-NLS-Token"],
    ).toBe("nls-token");
  });

  it("没有识别文本时返回可操作的无声语音错误", async () => {
    const fetchMock: typeof fetch = async () =>
      (
        new Response(
          JSON.stringify({
            task_id: "task-2",
            result: "",
            status: 20_000_000,
            message: "SUCCESS",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        )
      );

    await expect(
      recognizeAliyunSpeech(createWav(), config, {
        getToken: async () => "nls-token",
        fetch: fetchMock,
      }),
    ).rejects.toMatchObject({
      code: "SPEECH_NO_SPEECH",
      status: 422,
    });
  });

  it("按项目地域选择对应识别网关", async () => {
    const urls: string[] = [];
    const fetchMock: typeof fetch = async (url) => {
      urls.push(String(url));
      return new Response(
        JSON.stringify({
          task_id: "task-beijing",
          result: "测试",
          status: 20_000_000,
          message: "SUCCESS",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    };

    await recognizeAliyunSpeech(
      createWav(),
      { ...config, regionId: "cn-beijing" },
      {
        getToken: async () => "nls-token",
        fetch: fetchMock,
      },
    );
    expect(urls[0]).toContain("nls-gateway-cn-beijing.aliyuncs.com");
  });

  it("将阿里云网络超时映射为 504，而不是通用 500", async () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";
    const fetchMock: typeof fetch = async () => {
      throw timeout;
    };

    await expect(
      recognizeAliyunSpeech(createWav(), config, {
        getToken: async () => "nls-token",
        fetch: fetchMock,
      }),
    ).rejects.toMatchObject({
      code: "SPEECH_PROVIDER_TIMEOUT",
      status: 504,
    });
  });

  it("分块上传超过上限时立即返回 413", async () => {
    const oversized = new Uint8Array(2_500_001);
    const request = new Request(
      "http://localhost/api/speech/transcribe",
      {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(oversized.subarray(0, 1_500_000));
            controller.enqueue(oversized.subarray(1_500_000));
            controller.close();
          },
        }),
        duplex: "half",
      } as RequestInit & { duplex: "half" },
    );
    const response = await transcribeRoute(request);
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "SPEECH_AUDIO_TOO_LARGE" },
    });
  });

  it("默认拒绝非本机转写请求，避免远程消耗语音额度", async () => {
    const response = await transcribeRoute(
      new Request("https://example.com/api/speech/transcribe", {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
      }),
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "SPEECH_LOCAL_ONLY" },
    });
  });
});
