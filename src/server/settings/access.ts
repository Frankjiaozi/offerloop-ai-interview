import { AppError } from "@/server/errors";

function assertLoopbackRequest(
  request: Request,
  allowRemoteEnv: string,
  errorCode: string,
  message: string,
  developmentOnly = false,
) {
  if (
    (!developmentOnly || process.env.NODE_ENV !== "production") &&
    process.env[allowRemoteEnv] === "true"
  ) {
    return;
  }
  const hostname = new URL(request.url).hostname;
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    return;
  }
  throw new AppError(errorCode, message, 403);
}

export function assertLocalSettingsAccess(request: Request) {
  assertLoopbackRequest(
    request,
    "ALLOW_REMOTE_SETTINGS",
    "SETTINGS_LOCAL_ONLY",
    "系统设置只允许在本机访问",
  );
}

export function assertLocalSpeechAccess(request: Request) {
  assertLoopbackRequest(
    request,
    "ALLOW_REMOTE_SPEECH",
    "SPEECH_LOCAL_ONLY",
    "语音接口只允许在本机访问；公网部署请先增加登录鉴权和限流。",
    true,
  );
}
