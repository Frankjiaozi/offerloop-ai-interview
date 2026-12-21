import { z } from "zod";
import {
  MATERIAL_IMPORT_LIMITS,
  MaterialImportFileSchema,
  MaterialImportRequestSchema,
  MaterialImportResponseSchema,
  type MaterialImportFormat,
  type MaterialImportResponse,
} from "@/contracts/materials";
import { AppError, createMaterialImportError } from "@/server/errors";
import { handleApi } from "@/server/http";
import {
  detectMaterialImportFormat,
  importResumeFile,
} from "@/server/rag/material-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALIDATION_ERROR_MESSAGE = "请求参数不符合接口契约";

const materialImportFormSchema = z.object({
  kind: z.array(MaterialImportRequestSchema.shape.kind).length(1),
  file: z
    .array(
      z.custom<File>(
        (value) => value instanceof File,
        { error: "file 必须是单个上传文件" },
      ),
    )
    .length(1),
  fileName: MaterialImportFileSchema.shape.fileName,
});

function createFormDataValidationError(): AppError {
  const parsed = z
    .object(
      { body: z.unknown() },
      { error: "请求体必须是合法的 multipart/form-data 表单" },
    )
    .safeParse(undefined);
  return new AppError(
    "VALIDATION_ERROR",
    VALIDATION_ERROR_MESSAGE,
    422,
    parsed.success ? { errors: [] } : z.treeifyError(parsed.error),
  );
}

async function readImportForm(request: Request) {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("multipart/form-data")) {
    throw createFormDataValidationError();
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw createFormDataValidationError();
  }

  const kindValues = formData.getAll("kind");
  const fileValues = formData.getAll("file");
  const fileCandidate =
    fileValues.length === 1 && fileValues[0] instanceof File
      ? fileValues[0]
      : null;
  const parsed = materialImportFormSchema.safeParse({
    kind: kindValues,
    file: fileValues,
    fileName: fileCandidate?.name,
  });
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      VALIDATION_ERROR_MESSAGE,
      422,
      z.treeifyError(parsed.error),
    );
  }

  return {
    file: parsed.data.file[0],
    fileName: parsed.data.fileName,
  };
}

async function parseWithTimeout(input: {
  fileName: string;
  bytes: Uint8Array;
  format: MaterialImportFormat;
}): Promise<MaterialImportResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const parsing = importResumeFile(input);
  parsing.catch(() => undefined);
  try {
    return await Promise.race([
      parsing,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(createMaterialImportError("MATERIAL_IMPORT_TIMEOUT"));
        }, MATERIAL_IMPORT_LIMITS.parseTimeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function POST(request: Request) {
  return handleApi(async () => {
    const { file, fileName } = await readImportForm(request);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength > MATERIAL_IMPORT_LIMITS.maxFileBytes) {
      throw createMaterialImportError("MATERIAL_IMPORT_FILE_TOO_LARGE");
    }

    const format = detectMaterialImportFormat(bytes);
    if (format === null) {
      throw createMaterialImportError("MATERIAL_IMPORT_FORMAT_UNSUPPORTED");
    }

    const result = await parseWithTimeout({ fileName, bytes, format });
    const parsed = MaterialImportResponseSchema.safeParse(result);
    if (!parsed.success) {
      throw new Error("材料导入结果不符合响应契约");
    }
    return parsed.data;
  });
}
