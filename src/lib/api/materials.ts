import {
  MATERIAL_IMPORT_ERROR_DEFINITIONS,
  MATERIAL_IMPORT_LIMITS,
  MaterialImportFileSchema,
  MaterialImportResponseSchema,
  materialImportFormatFromFileName,
  type MaterialImportResponse,
} from "@/contracts/materials";
import { ApiClientError } from "./client";

export function getResumeImportFileError(
  file: Pick<File, "name" | "size">,
): string | null {
  if (!materialImportFormatFromFileName(file.name)) {
    return MATERIAL_IMPORT_ERROR_DEFINITIONS
      .MATERIAL_IMPORT_FORMAT_UNSUPPORTED.message;
  }
  if (file.size <= 0) {
    return "文件内容为空，请重新选择 PDF 或 DOCX 简历。";
  }
  if (file.size > MATERIAL_IMPORT_LIMITS.maxFileBytes) {
    return MATERIAL_IMPORT_ERROR_DEFINITIONS
      .MATERIAL_IMPORT_FILE_TOO_LARGE.message;
  }
  const parsed = MaterialImportFileSchema.safeParse({
    fileName: file.name,
    sizeBytes: file.size,
  });
  return parsed.success ? null : "简历文件名不符合上传要求。";
}

export const materialsApi = {
  async importResume(file: File): Promise<MaterialImportResponse> {
    const validationError = getResumeImportFileError(file);
    if (validationError) {
      throw new ApiClientError("VALIDATION_ERROR", validationError, 422);
    }

    const formData = new FormData();
    formData.append("kind", "resume");
    formData.append("file", file);

    let response: Response;
    try {
      response = await fetch("/api/materials/import", {
        method: "POST",
        body: formData,
        cache: "no-store",
      });
    } catch {
      throw new ApiClientError(
        "REQUEST_FAILED",
        "无法连接材料解析服务，请确认本地服务已启动。",
        0,
      );
    }

    const payload = (await response.json().catch(() => null)) as
      | {
          error?: { code?: string; message?: string; details?: unknown };
        }
      | null;
    if (!response.ok) {
      throw new ApiClientError(
        payload?.error?.code ?? "REQUEST_FAILED",
        payload?.error?.message ?? `材料解析失败（${response.status}）`,
        response.status,
        payload?.error?.details,
      );
    }

    const parsed = MaterialImportResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiClientError(
        "CONTRACT_MISMATCH",
        "材料导入响应与前端契约不一致",
        response.status,
      );
    }
    return parsed.data;
  },
};
