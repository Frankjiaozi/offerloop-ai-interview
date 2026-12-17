import type { z } from "zod";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function readError(response: Response) {
  return (await response.json().catch(() => ({}))) as ApiErrorPayload;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit | undefined,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const payload = await readError(response);
    throw new ApiClientError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `请求失败（${response.status}）`,
      response.status,
      payload.error?.details,
    );
  }
  const payload = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiClientError(
      "CONTRACT_MISMATCH",
      "接口响应与前端契约不一致",
      response.status,
    );
  }
  return parsed.data;
}

export async function binaryFetch<T>(
  path: string,
  audio: Blob,
  schema: z.ZodType<T>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": audio.type || "audio/wav" },
      body: audio,
      cache: "no-store",
      signal: AbortSignal.timeout(70_000),
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      ["AbortError", "TimeoutError"].includes(error.name)
    ) {
      throw new ApiClientError(
        "REQUEST_TIMEOUT",
        "语音识别请求超时，请稍后重试。",
        504,
      );
    }
    throw new ApiClientError(
      "REQUEST_FAILED",
      "无法连接语音识别服务。",
      0,
    );
  }
  if (!response.ok) {
    const payload = await readError(response);
    throw new ApiClientError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? `请求失败（${response.status}）`,
      response.status,
      payload.error?.details,
    );
  }
  const payload = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiClientError(
      "CONTRACT_MISMATCH",
      "接口响应与前端契约不一致",
      response.status,
    );
  }
  return parsed.data;
}
