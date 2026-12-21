import { z } from "zod";
import {
  MATERIAL_IMPORT_ERROR_DEFINITIONS,
  type MaterialImportErrorCode,
} from "@/contracts/materials";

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

/**
 * 材料导入统一错误入口：复用 AppError 与通用错误响应结构，
 * 状态码和默认文案来自 src/contracts/materials.ts 的错误码单源。
 */
export function createMaterialImportError(
  code: MaterialImportErrorCode,
  message?: string,
): AppError {
  const definition = MATERIAL_IMPORT_ERROR_DEFINITIONS[code];
  return new AppError(code, message ?? definition.message, definition.status);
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
