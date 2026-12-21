import { z } from "zod";
import { CandidateMaterialInputSchema } from "./knowledge";

/** 首版材料导入仅支持简历，其他材料类型保持粘贴文本入口。 */
export const MATERIAL_IMPORT_KINDS = ["resume"] as const;
export const MaterialImportKindSchema = z.enum(MATERIAL_IMPORT_KINDS);
export type MaterialImportKind = z.infer<typeof MaterialImportKindSchema>;

/** 首版仅支持文本型 PDF 与 DOCX，真实格式由服务端按文件内容判定。 */
export const MATERIAL_IMPORT_FORMATS = ["pdf", "docx"] as const;
export const MaterialImportFormatSchema = z.enum(MATERIAL_IMPORT_FORMATS);
export type MaterialImportFormat = z.infer<typeof MaterialImportFormatSchema>;

export const MATERIAL_IMPORT_LIMITS = {
  /** 单个上传文件不超过 10 MB（10,485,760 字节）。 */
  maxFileBytes: 10 * 1024 * 1024,
  /** PDF 不超过 30 页。 */
  maxPdfPages: 30,
  /** 提取正文与 CandidateMaterialInputSchema.content 保持一致，超限报错不静默截断。 */
  maxContentChars: 20000,
  /** 单次解析总超时（毫秒）。 */
  parseTimeoutMs: 10_000,
  /** 异常压缩与资源消耗限制：展开后总字节数、最大压缩比与归档条目数。 */
  maxDecompressedBytes: 50 * 1024 * 1024,
  maxCompressionRatio: 100,
  maxArchiveEntries: 256,
  maxFileNameChars: 255,
} as const;

export const MATERIAL_IMPORT_ERROR_CODES = [
  "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
  "MATERIAL_IMPORT_FILE_TOO_LARGE",
  "MATERIAL_IMPORT_PDF_TOO_MANY_PAGES",
  "MATERIAL_IMPORT_FILE_CORRUPTED",
  "MATERIAL_IMPORT_PDF_ENCRYPTED",
  "MATERIAL_IMPORT_NO_TEXT_LAYER",
  "MATERIAL_IMPORT_CONTENT_TOO_LONG",
  "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
  "MATERIAL_IMPORT_TIMEOUT",
] as const;

export const MaterialImportErrorCodeSchema = z.enum(
  MATERIAL_IMPORT_ERROR_CODES,
);
export type MaterialImportErrorCode = z.infer<
  typeof MaterialImportErrorCodeSchema
>;

export interface MaterialImportErrorDefinition {
  readonly status: number;
  readonly message: string;
}

/**
 * 错误码与 HTTP 状态、默认文案的单源定义。
 * 服务端统一通过 src/server/errors.ts 的 AppError（createMaterialImportError）
 * 抛出，响应结构保持通用 { error: { code, message } }。
 */
export const MATERIAL_IMPORT_ERROR_DEFINITIONS: Record<
  MaterialImportErrorCode,
  MaterialImportErrorDefinition
> = {
  MATERIAL_IMPORT_FORMAT_UNSUPPORTED: {
    status: 415,
    message: "仅支持 PDF（.pdf）或 DOCX（.docx）格式的简历文件",
  },
  MATERIAL_IMPORT_FILE_TOO_LARGE: {
    status: 413,
    message: "简历文件大小不能超过 10 MB",
  },
  MATERIAL_IMPORT_PDF_TOO_MANY_PAGES: {
    status: 422,
    message: "PDF 页数不能超过 30 页",
  },
  MATERIAL_IMPORT_FILE_CORRUPTED: {
    status: 422,
    message: "文件已损坏或无法按 PDF/DOCX 解析",
  },
  MATERIAL_IMPORT_PDF_ENCRYPTED: {
    status: 422,
    message: "暂不支持加密的 PDF 文件，请移除密码保护后重试",
  },
  MATERIAL_IMPORT_NO_TEXT_LAYER: {
    status: 422,
    message: "未能从文件中提取到可用文本，扫描件或图片 PDF 暂不支持",
  },
  MATERIAL_IMPORT_CONTENT_TOO_LONG: {
    status: 422,
    message: "提取正文超过 20000 字符上限，请精简简历后重试",
  },
  MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED: {
    status: 422,
    message: "文件压缩内容或资源占用超出安全限制",
  },
  MATERIAL_IMPORT_TIMEOUT: {
    status: 504,
    message: "文件解析超时，请稍后重试",
  },
};

/**
 * 参数校验错误口径：`kind` 缺失或非 `resume`、`file` 缺失或非单个文件、
 * multipart 字段名/结构错误、`fileName` 不合法等参数层失败，统一复用通用
 * `VALIDATION_ERROR`（422），不占用 `MATERIAL_IMPORT_ERROR_CODES`。
 * 后者仅用于参数校验通过后的文件格式、解析、资源限制与超时失败。
 * 文件实际字节数超过 10 MB 仍按 `MATERIAL_IMPORT_FILE_TOO_LARGE`（413）返回。
 */
export const MATERIAL_IMPORT_VALIDATION_ERROR = {
  code: "VALIDATION_ERROR",
  status: 422,
} as const;

/** multipart/form-data 字段：kind=resume，file=单个 PDF/DOCX 文件；参数校验失败经 normalizeUnknownError 转 VALIDATION_ERROR。 */
export const MaterialImportRequestSchema = z.object({
  kind: MaterialImportKindSchema,
});
export type MaterialImportRequest = z.infer<
  typeof MaterialImportRequestSchema
>;

/** 上传文件的元数据约束；真实格式与内容校验由服务端解析阶段完成。 */
export const MaterialImportFileSchema = z.object({
  fileName: z.string().trim().min(1).max(MATERIAL_IMPORT_LIMITS.maxFileNameChars),
  sizeBytes: z.number().int().min(1).max(MATERIAL_IMPORT_LIMITS.maxFileBytes),
});
export type MaterialImportFile = z.infer<typeof MaterialImportFileSchema>;

export const MaterialImportUploadSchema = MaterialImportRequestSchema.extend({
  file: MaterialImportFileSchema,
});
export type MaterialImportUpload = z.infer<typeof MaterialImportUploadSchema>;

/**
 * 导入成功后的材料草稿，复用 CandidateMaterialInputSchema 的 title（1～60）
 * 与 content（1～20000）约束，并将 kind 收窄为 resume。
 */
export const MaterialImportMaterialSchema =
  CandidateMaterialInputSchema.extend({
    kind: MaterialImportKindSchema,
  });
export type MaterialImportMaterial = z.infer<
  typeof MaterialImportMaterialSchema
>;

export const MaterialImportMetaSchema = z.object({
  format: MaterialImportFormatSchema,
  fileName: z.string().trim().min(1).max(MATERIAL_IMPORT_LIMITS.maxFileNameChars),
  /** PDF 为实际页数（1～30）；DOCX 不提供页数，固定为 null。 */
  pageCount: z
    .number()
    .int()
    .min(1)
    .max(MATERIAL_IMPORT_LIMITS.maxPdfPages)
    .nullable(),
  /**
   * 以服务端清洗、规范化后的最终正文长度为准，必须等于最终返回的
   * material.content 字符数；清洗后正文为空不返回成功响应，按
   * MATERIAL_IMPORT_NO_TEXT_LAYER 处理。
   */
  characterCount: z
    .number()
    .int()
    .min(1)
    .max(MATERIAL_IMPORT_LIMITS.maxContentChars),
});
export type MaterialImportMeta = z.infer<typeof MaterialImportMetaSchema>;

export const MaterialImportResponseSchema = z
  .object({
    material: MaterialImportMaterialSchema,
    meta: MaterialImportMetaSchema,
  })
  .superRefine((response, context) => {
    if (response.meta.characterCount !== response.material.content.length) {
      context.addIssue({
        code: "custom",
        path: ["meta", "characterCount"],
        message: "characterCount 必须等于提取正文的字符数",
      });
    }
    if (response.meta.format === "pdf" && response.meta.pageCount === null) {
      context.addIssue({
        code: "custom",
        path: ["meta", "pageCount"],
        message: "PDF 导入结果必须提供页数",
      });
    }
    if (response.meta.format === "docx" && response.meta.pageCount !== null) {
      context.addIssue({
        code: "custom",
        path: ["meta", "pageCount"],
        message: "DOCX 导入结果不提供页数",
      });
    }
  });
export type MaterialImportResponse = z.infer<
  typeof MaterialImportResponseSchema
>;

/**
 * 仅根据文件名后缀给出格式提示，用于早期校验与默认标题；
 * 真实格式必须由服务端读取文件内容判定，不能信任扩展名或 MIME。
 */
export function materialImportFormatFromFileName(
  fileName: string,
): MaterialImportFormat | null {
  const normalized = fileName.trim().toLowerCase();
  if (normalized.endsWith(".pdf")) {
    return "pdf";
  }
  if (normalized.endsWith(".docx")) {
    return "docx";
  }
  return null;
}

/** 由文件名生成可修改的默认标题：去掉路径与扩展名，1～60 字符。 */
export function defaultMaterialImportTitle(fileName: string): string {
  const baseName = fileName.trim().split(/[\\/]/).pop() ?? "";
  const withoutExtension = baseName.replace(/\.(pdf|docx)$/i, "").trim();
  const candidate = (withoutExtension || "简历").slice(0, 60).trim();
  return candidate.length > 0 ? candidate : "简历";
}
