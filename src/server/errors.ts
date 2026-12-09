import { z } from "zod";

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function normalizeUnknownError(error: unknown) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof z.ZodError) {
    return new AppError(
      "VALIDATION_ERROR",
      "请求参数不符合接口契约",
      422,
      z.treeifyError(error),
    );
  }

  if (error instanceof Error) {
    console.error("[server-error]", error);
    return new AppError("INTERNAL_ERROR", "服务器内部错误", 500);
  }

  return new AppError("INTERNAL_ERROR", "发生未知错误", 500);
}
