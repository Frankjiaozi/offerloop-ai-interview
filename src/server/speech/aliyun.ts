import AliyunNlsMetaClient, {
  type CreateTokenResponse,
} from "@alicloud/nls-cloud-meta20190228";
import { Config } from "@alicloud/openapi-client";
import { z } from "zod";
import type {
  AliyunNlsRegion,
  SpeechTestResult,
} from "@/contracts/speech";
import { AppError } from "@/server/errors";
import {
  resolveSpeechConfig,
  type AliyunSpeechConfig,
} from "./settings";

const SAMPLE_AUDIO_URL =
  "https://gw.alipayobjects.com/os/bmw-prod/0574ee2e-f494-45a5-820f-63aee583045a.wav";
const MAX_AUDIO_BYTES = 2_500_000;
const MAX_AUDIO_DURATION_MS = 60_000;
const TOKEN_REFRESH_MARGIN_MS = 5 * 60_000;
const NLS_TIMEOUT_MS = 45_000;

const GATEWAY_BY_REGION: Record<AliyunNlsRegion, string> = {
  "cn-shanghai": "https://nls-gateway-cn-shanghai.aliyuncs.com",
  "cn-beijing": "https://nls-gateway-cn-beijing.aliyuncs.com",
  "cn-shenzhen": "https://nls-gateway-cn-shenzhen.aliyuncs.com",
};

const AliyunAsrResponseSchema = z.object({
  task_id: z.string().optional(),
  result: z.string().optional(),
  status: z.number().int(),
  message: z.string().optional(),
});

interface TokenCacheEntry {
  token: string;
  expiresAtMs: number;
}

const speechGlobals = globalThis as typeof globalThis & {
  __offerLoopAliyunTokenCache?: Map<string, TokenCacheEntry>;
};

const tokenCache =
  speechGlobals.__offerLoopAliyunTokenCache ??
  (speechGlobals.__offerLoopAliyunTokenCache = new Map());

type FetchLike = typeof fetch;

export interface AliyunSpeechDependencies {
  fetch?: FetchLike;
  getToken?: (config: AliyunSpeechConfig) => Promise<string>;
}

function tokenCacheKey(config: AliyunSpeechConfig) {
  return `${config.regionId}:${config.accessKeyId}`;
}

function isTimeoutError(error: unknown) {
  return (
    error instanceof Error &&
    ["AbortError", "TimeoutError"].includes(error.name)
  );
}

async function createAliyunToken(config: AliyunSpeechConfig) {
  let response: CreateTokenResponse;
  try {
    const client = new AliyunNlsMetaClient(new Config({
      accessKeyId: config.accessKeyId,
      accessKeySecret: config.accessKeySecret,
      endpoint: "nls-meta.cn-shanghai.aliyuncs.com",
      regionId: "cn-shanghai",
      type: "access_key",
      connectTimeout: 10_000,
      readTimeout: 20_000,
    }));
    response = await client.createToken();
  } catch (error) {
    if (isTimeoutError(error)) {
      throw new AppError(
        "SPEECH_TOKEN_TIMEOUT",
        "阿里云语音鉴权超时，请检查网络后重试。",
        504,
      );
    }
    throw new AppError(
      "SPEECH_TOKEN_FAILED",
      "无法连接阿里云语音鉴权服务，请检查网络、代理和系统时间。",
      502,
    );
  }
  const body = response.body;
  const token = body?.token?.id?.trim();
  const expireTime = body?.token?.expireTime;
  if (!token || !expireTime) {
    const providerMessage = body?.errMsg ?? "";
    const permissionDenied =
      /no permission|permission denied|40020503/i.test(
        providerMessage,
      );
    throw new AppError(
      permissionDenied
        ? "SPEECH_PERMISSION_DENIED"
        : "SPEECH_TOKEN_FAILED",
      permissionDenied
        ? "阿里云 Token 获取失败：RAM 用户缺少智能语音权限，请授予 AliyunNLSSpeechServiceAccess。"
        : providerMessage
        ? `阿里云 Token 获取失败：${providerMessage}`
        : "阿里云 Token 获取失败，请检查 AccessKey 和智能语音服务权限。",
      502,
    );
  }
  tokenCache.set(tokenCacheKey(config), {
    token,
    expiresAtMs: expireTime * 1000 - TOKEN_REFRESH_MARGIN_MS,
  });
  return token;
}

async function getAliyunToken(
  config: AliyunSpeechConfig,
  dependencies: AliyunSpeechDependencies,
) {
  if (dependencies.getToken) {
    return dependencies.getToken(config);
  }
  const cached = tokenCache.get(tokenCacheKey(config));
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.token;
  }
  return createAliyunToken(config);
}

function invalidateAliyunToken(config: AliyunSpeechConfig) {
  tokenCache.delete(tokenCacheKey(config));
}

function readAscii(buffer: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(
    ...buffer.subarray(offset, offset + length),
  );
}

function readUint16(buffer: Uint8Array, offset: number) {
  return new DataView(
    buffer.buffer,
    buffer.byteOffset,
    buffer.byteLength,
  ).getUint16(offset, true);
}

function readUint32(buffer: Uint8Array, offset: number) {
  return new DataView(
    buffer.buffer,
    buffer.byteOffset,
    buffer.byteLength,
  ).getUint32(offset, true);
}

export function validateAliyunWav(audio: Uint8Array) {
  if (audio.byteLength > MAX_AUDIO_BYTES) {
    throw new AppError(
      "SPEECH_AUDIO_TOO_LARGE",
      "录音文件过大，请将单次回答控制在 60 秒以内。",
      413,
    );
  }
  if (
    audio.byteLength < 44 ||
    readAscii(audio, 0, 4) !== "RIFF" ||
    readAscii(audio, 8, 4) !== "WAVE"
  ) {
    throw new AppError(
      "SPEECH_AUDIO_INVALID",
      "录音不是有效的 WAV 文件。",
      415,
    );
  }
  if (readUint32(audio, 4) + 8 > audio.byteLength) {
    throw new AppError(
      "SPEECH_AUDIO_INVALID",
      "WAV 文件声明长度与实际数据不一致。",
      415,
    );
  }

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let byteRate = 0;
  let blockAlign = 0;
  let bitsPerSample = 0;
  let dataSize = 0;
  while (offset + 8 <= audio.byteLength) {
    const chunkId = readAscii(audio, offset, 4);
    const chunkSize = readUint32(audio, offset + 4);
    const chunkStart = offset + 8;
    if (chunkStart + chunkSize > audio.byteLength) break;
    if (chunkId === "fmt " && chunkSize >= 16) {
      audioFormat = readUint16(audio, chunkStart);
      channels = readUint16(audio, chunkStart + 2);
      sampleRate = readUint32(audio, chunkStart + 4);
      byteRate = readUint32(audio, chunkStart + 8);
      blockAlign = readUint16(audio, chunkStart + 12);
      bitsPerSample = readUint16(audio, chunkStart + 14);
    } else if (chunkId === "data") {
      dataSize = chunkSize;
      break;
    }
    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (
    audioFormat !== 1 ||
    channels !== 1 ||
    sampleRate !== 16_000 ||
    bitsPerSample !== 16 ||
    byteRate !== 32_000 ||
    blockAlign !== 2 ||
    dataSize % blockAlign !== 0 ||
    dataSize <= 0
  ) {
    throw new AppError(
      "SPEECH_AUDIO_INVALID",
      "录音需为 16 kHz、16 bit、单声道 WAV 格式。",
      415,
    );
  }
  const durationMs = Math.round((dataSize / byteRate) * 1000);
  if (durationMs < 300) {
    throw new AppError(
      "SPEECH_AUDIO_TOO_SHORT",
      "录音时间太短，请完整说出一句回答后重试。",
      422,
    );
  }
  if (durationMs > MAX_AUDIO_DURATION_MS) {
    throw new AppError(
      "SPEECH_AUDIO_TOO_LONG",
      "阿里云一句话识别单次不能超过 60 秒，请分段回答。",
      422,
    );
  }
  return durationMs;
}

function aliyunError(status: number, message: string) {
  if (status === 40000004) {
    return new AppError(
      "SPEECH_PROVIDER_TIMEOUT",
      "阿里云语音识别超时，请缩短回答后重试。",
      504,
    );
  }
  if (status === 40000001) {
    return new AppError(
      "SPEECH_AUTH_FAILED",
      "阿里云语音鉴权失败，请检查 AppKey 与 AccessKey 是否属于同一账号。",
      502,
    );
  }
  if (status === 40000005) {
    return new AppError(
      "SPEECH_RATE_LIMITED",
      "阿里云语音请求过于频繁，请稍后重试。",
      429,
    );
  }
  if ([41010100, 41010101].includes(status)) {
    return new AppError(
      "SPEECH_AUDIO_INVALID",
      "阿里云无法识别当前音频格式或采样率。",
      415,
    );
  }
  if (status >= 50000000) {
    return new AppError(
      "SPEECH_PROVIDER_ERROR",
      "阿里云语音服务暂时不可用，请稍后重试。",
      502,
    );
  }
  return new AppError(
    "SPEECH_REQUEST_FAILED",
    message ? `阿里云语音识别失败：${message}` : "阿里云语音识别失败。",
    422,
  );
}

async function requestAliyunRecognition(
  audio: Uint8Array,
  config: AliyunSpeechConfig,
  token: string,
  fetchImpl: FetchLike,
) {
  const url = new URL(
    `${GATEWAY_BY_REGION[config.regionId]}/stream/v1/asr`,
  );
  url.searchParams.set("appkey", config.appKey);
  url.searchParams.set("format", "wav");
  url.searchParams.set("sample_rate", "16000");
  url.searchParams.set("enable_punctuation_prediction", "true");
  url.searchParams.set("enable_inverse_text_normalization", "true");
  url.searchParams.set("enable_voice_detection", "true");
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "X-NLS-Token": token,
        "Content-Type": "application/octet-stream",
      },
      body: Uint8Array.from(audio).buffer,
      signal: AbortSignal.timeout(NLS_TIMEOUT_MS),
    });
  } catch (error) {
    if (isTimeoutError(error)) {
      throw new AppError(
        "SPEECH_PROVIDER_TIMEOUT",
        "阿里云语音识别超时，请稍后重试。",
        504,
      );
    }
    throw new AppError(
      "SPEECH_PROVIDER_ERROR",
      "无法连接阿里云语音识别服务，请检查网络或代理。",
      502,
    );
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    if (isTimeoutError(error)) {
      throw new AppError(
        "SPEECH_PROVIDER_TIMEOUT",
        "读取阿里云语音结果超时，请稍后重试。",
        504,
      );
    }
    throw new AppError(
      "SPEECH_PROVIDER_ERROR",
      `阿里云语音返回了无法解析的响应（HTTP ${response.status}）。`,
      502,
    );
  }
  const parsed = AliyunAsrResponseSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new AppError(
      "SPEECH_PROVIDER_ERROR",
      `阿里云语音响应异常（HTTP ${response.status}）。`,
      502,
    );
  }
  if (parsed.data.status !== 20000000) {
    throw aliyunError(
      parsed.data.status,
      parsed.data.message?.trim() || "",
    );
  }
  const text = parsed.data.result?.trim() || "";
  if (!text) {
    throw new AppError(
      "SPEECH_NO_SPEECH",
      "阿里云没有识别到有效语音，请靠近麦克风清晰说一句话后重试。",
      422,
    );
  }
  return {
    text,
    taskId: parsed.data.task_id ?? null,
  };
}

export async function recognizeAliyunSpeech(
  audio: Uint8Array,
  config: AliyunSpeechConfig,
  dependencies: AliyunSpeechDependencies = {},
) {
  const durationMs = validateAliyunWav(audio);
  const fetchImpl = dependencies.fetch ?? fetch;
  let token = await getAliyunToken(config, dependencies);
  try {
    const result = await requestAliyunRecognition(
      audio,
      config,
      token,
      fetchImpl,
    );
    return {
      ...result,
      provider: "aliyun" as const,
      durationMs,
    };
  } catch (error) {
    if (
      error instanceof AppError &&
      error.code === "SPEECH_AUTH_FAILED" &&
      !dependencies.getToken
    ) {
      invalidateAliyunToken(config);
      token = await getAliyunToken(config, dependencies);
      const result = await requestAliyunRecognition(
        audio,
        config,
        token,
        fetchImpl,
      );
      return {
        ...result,
        provider: "aliyun" as const,
        durationMs,
      };
    }
    throw error;
  }
}

let sampleAudioCache: Uint8Array | null = null;

async function loadOfficialSample(fetchImpl: FetchLike) {
  if (sampleAudioCache) return sampleAudioCache;
  const response = await fetchImpl(SAMPLE_AUDIO_URL, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`sample download HTTP ${response.status}`);
  }
  sampleAudioCache = new Uint8Array(await response.arrayBuffer());
  return sampleAudioCache;
}

export async function testAliyunSpeechConfig(
  input: unknown,
  dependencies: AliyunSpeechDependencies = {},
): Promise<SpeechTestResult> {
  const startedAt = Date.now();
  const config = resolveSpeechConfig(input);
  if (!config) {
    return {
      ok: false,
      provider: "aliyun",
      latencyMs: 0,
      message: "请完整填写项目 AppKey、AccessKey ID 和 AccessKey Secret。",
    };
  }
  try {
    const fetchImpl = dependencies.fetch ?? fetch;
    const sample = await loadOfficialSample(fetchImpl);
    const result = await recognizeAliyunSpeech(sample, config, {
      ...dependencies,
      fetch: fetchImpl,
    });
    return {
      ok: true,
      provider: "aliyun",
      latencyMs: Date.now() - startedAt,
      message: `语音链路正常，阿里云示例音频识别为“${result.text}”。`,
    };
  } catch (error) {
    return {
      ok: false,
      provider: "aliyun",
      latencyMs: Date.now() - startedAt,
      message:
        error instanceof Error
          ? error.message
          : "阿里云语音连接测试失败。",
    };
  }
}
