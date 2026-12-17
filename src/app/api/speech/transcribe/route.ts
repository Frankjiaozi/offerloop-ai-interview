import { AppError } from "@/server/errors";
import { handleApi } from "@/server/http";
import { assertLocalSpeechAccess } from "@/server/settings/access";
import { recognizeAliyunSpeech } from "@/server/speech/aliyun";
import { requireSpeechConfig } from "@/server/speech/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_CONTENT_LENGTH = 2_500_000;

async function readAudioBody(request: Request) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_CONTENT_LENGTH) {
        await reader.cancel().catch(() => undefined);
        throw new AppError(
          "SPEECH_AUDIO_TOO_LARGE",
          "录音文件过大，请将单次回答控制在 60 秒以内。",
          413,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const audio = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    audio.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return audio;
}

export function POST(request: Request) {
  return handleApi(async () => {
    assertLocalSpeechAccess(request);
    const contentType = request.headers.get("content-type") ?? "";
    if (
      !contentType.includes("audio/wav") &&
      !contentType.includes("application/octet-stream")
    ) {
      throw new AppError(
        "SPEECH_AUDIO_CONTENT_TYPE",
        "请上传 WAV 音频。",
        415,
      );
    }
    const contentLength = Number(
      request.headers.get("content-length") ?? "0",
    );
    if (contentLength > MAX_CONTENT_LENGTH) {
      throw new AppError(
        "SPEECH_AUDIO_TOO_LARGE",
        "录音文件过大，请将单次回答控制在 60 秒以内。",
        413,
      );
    }
    const audio = await readAudioBody(request);
    if (audio.byteLength === 0) {
      throw new AppError(
        "SPEECH_AUDIO_EMPTY",
        "没有收到录音数据。",
        422,
      );
    }
    return recognizeAliyunSpeech(audio, requireSpeechConfig());
  });
}
