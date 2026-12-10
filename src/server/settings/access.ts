import { AppError } from "@/server/errors";

export function assertLocalSettingsAccess(request: Request) {
  if (process.env.ALLOW_REMOTE_SETTINGS === "true") {
    return;
  }
  const hostname = new URL(request.url).hostname;
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1"
  ) {
    return;
  }
  throw new AppError(
    "SETTINGS_LOCAL_ONLY",
    "模型设置只允许在本机访问",
    403,
  );
}
