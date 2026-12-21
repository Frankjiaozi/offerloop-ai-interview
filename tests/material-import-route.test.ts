import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MATERIAL_IMPORT_ERROR_DEFINITIONS,
  MATERIAL_IMPORT_LIMITS,
  MaterialImportResponseSchema,
  type MaterialImportErrorCode,
  type MaterialImportResponse,
} from "@/contracts/materials";
import { createMaterialImportError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  detectMaterialImportFormat: vi.fn(),
  importResumeFile: vi.fn(),
}));

vi.mock("@/server/rag/material-import", () => ({
  detectMaterialImportFormat: mocks.detectMaterialImportFormat,
  importResumeFile: mocks.importResumeFile,
}));

import { POST } from "@/app/api/materials/import/route";

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

const IMPORT_URL = "http://localhost/api/materials/import";
type BinaryBytes = Uint8Array<ArrayBuffer>;
const PDF_BYTES: BinaryBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
const DOCX_BYTES: BinaryBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);

const pdfContent = "PDF 简历正文";
const pdfResponse: MaterialImportResponse = {
  material: {
    kind: "resume",
    title: "我的简历",
    content: pdfContent,
  },
  meta: {
    format: "pdf",
    fileName: "我的简历.pdf",
    pageCount: 2,
    characterCount: pdfContent.length,
  },
};

const docxContent = "DOCX 简历正文";
const docxResponse: MaterialImportResponse = {
  material: {
    kind: "resume",
    title: "我的简历",
    content: docxContent,
  },
  meta: {
    format: "docx",
    fileName: "我的简历.docx",
    pageCount: null,
    characterCount: docxContent.length,
  },
};

function createFormData(fields: Array<[string, string | Blob]>): FormData {
  const formData = new FormData();
  for (const [key, value] of fields) {
    formData.append(key, value);
  }
  return formData;
}

function createFile(name = "我的简历.pdf", bytes: BinaryBytes = PDF_BYTES): File {
  return new File([bytes], name, { type: "application/pdf" });
}

function createResumeForm(options?: {
  kind?: string;
  fileName?: string;
  bytes?: BinaryBytes;
}): FormData {
  return createFormData([
    ["kind", options?.kind ?? "resume"],
    [
      "file",
      createFile(options?.fileName ?? "我的简历.pdf", options?.bytes),
    ],
  ]);
}

async function postForm(formData: FormData): Promise<Response> {
  const request = new Request(IMPORT_URL, {
    method: "POST",
    body: formData,
  });
  return POST(request);
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function collectErrorMessages(node: unknown): string[] {
  if (!node || typeof node !== "object") {
    return [];
  }
  const record = node as {
    errors?: unknown;
    items?: unknown;
    properties?: unknown;
  };
  const messages: string[] = [];
  if (Array.isArray(record.errors)) {
    for (const message of record.errors) {
      if (typeof message === "string") {
        messages.push(message);
      }
    }
  }
  if (Array.isArray(record.items)) {
    for (const item of record.items) {
      messages.push(...collectErrorMessages(item));
    }
  }
  if (record.properties && typeof record.properties === "object") {
    for (const child of Object.values(record.properties)) {
      messages.push(...collectErrorMessages(child));
    }
  }
  return messages;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.detectMaterialImportFormat.mockReturnValue("pdf");
  mocks.importResumeFile.mockResolvedValue(pdfResponse);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("POST /api/materials/import", () => {
  const invalidCases: Array<{
    name: string;
    field: "kind" | "file" | "fileName";
    build: () => FormData;
  }> = [
    {
      name: "缺少 kind",
      field: "kind",
      build: () => createFormData([["file", createFile()]]),
    },
    {
      name: "kind 为 jd",
      field: "kind",
      build: () =>
        createFormData([
          ["kind", "jd"],
          ["file", createFile()],
        ]),
    },
    {
      name: "kind 非字符串",
      field: "kind",
      build: () =>
        createFormData([
          ["kind", new File(["x"], "kind.txt")],
          ["file", createFile()],
        ]),
    },
    {
      name: "kind 重复",
      field: "kind",
      build: () =>
        createFormData([
          ["kind", "resume"],
          ["kind", "resume"],
          ["file", createFile()],
        ]),
    },
    {
      name: "缺少 file",
      field: "file",
      build: () => createFormData([["kind", "resume"]]),
    },
    {
      name: "多个 file",
      field: "file",
      build: () =>
        createFormData([
          ["kind", "resume"],
          ["file", createFile("a.pdf")],
          ["file", createFile("b.pdf")],
        ]),
    },
    {
      name: "file 为普通字段",
      field: "file",
      build: () =>
        createFormData([
          ["kind", "resume"],
          ["file", "not-a-file"],
        ]),
    },
    {
      name: "fileName 为空白",
      field: "fileName",
      build: () => createResumeForm({ fileName: "   " }),
    },
    {
      name: "fileName 超过 255 字符",
      field: "fileName",
      build: () => createResumeForm({ fileName: `${"a".repeat(252)}.pdf` }),
    },
  ];

  for (const testCase of invalidCases) {
    it(`${testCase.name} → 422 VALIDATION_ERROR`, async () => {
      const response = await postForm(testCase.build());
      expect(response.status).toBe(422);

      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.error.message).toBe("请求参数不符合接口契约");
      const details = body.error.details as {
        errors?: unknown[];
        properties?: Record<string, unknown>;
      };
      expect(details).toBeDefined();
      expect(details.errors).toEqual([]);
      expect(
        collectErrorMessages(details.properties?.[testCase.field]).length,
      ).toBeGreaterThan(0);
      expect(JSON.stringify(details)).not.toContain("MATERIAL_IMPORT_");
      expect(mocks.detectMaterialImportFormat).not.toHaveBeenCalled();
      expect(mocks.importResumeFile).not.toHaveBeenCalled();
    });
  }

  it("非 multipart 请求 → 422 VALIDATION_ERROR", async () => {
    const request = new Request(IMPORT_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "resume" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(422);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.message).toBe("请求参数不符合接口契约");
    expect(body.error.details).toEqual({
      errors: ["请求体必须是合法的 multipart/form-data 表单"],
    });
    expect(mocks.detectMaterialImportFormat).not.toHaveBeenCalled();
  });

  it("multipart body 无法解析 → 422 VALIDATION_ERROR", async () => {
    const request = new Request(IMPORT_URL, {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=missing" },
      body: "not-a-valid-multipart-body",
    });
    const response = await POST(request);
    expect(response.status).toBe(422);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details).toEqual({
      errors: ["请求体必须是合法的 multipart/form-data 表单"],
    });
  });

  it("超过 10 MB 返回 413 MATERIAL_IMPORT_FILE_TOO_LARGE 且不做格式判定", async () => {
    const oversized = createFile(
      "太大.pdf",
      new Uint8Array(MATERIAL_IMPORT_LIMITS.maxFileBytes + 1),
    );
    const response = await postForm(
      createFormData([
        ["kind", "resume"],
        ["file", oversized],
      ]),
    );
    expect(response.status).toBe(413);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("MATERIAL_IMPORT_FILE_TOO_LARGE");
    expect(body.error.message).toBe(
      MATERIAL_IMPORT_ERROR_DEFINITIONS.MATERIAL_IMPORT_FILE_TOO_LARGE.message,
    );
    expect(mocks.detectMaterialImportFormat).not.toHaveBeenCalled();
    expect(mocks.importResumeFile).not.toHaveBeenCalled();
  });

  it("detect 返回 null → 415 MATERIAL_IMPORT_FORMAT_UNSUPPORTED", async () => {
    mocks.detectMaterialImportFormat.mockReturnValue(null);
    const response = await postForm(createResumeForm());
    expect(response.status).toBe(415);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("MATERIAL_IMPORT_FORMAT_UNSUPPORTED");
    expect(body.error.message).toBe(
      MATERIAL_IMPORT_ERROR_DEFINITIONS
        .MATERIAL_IMPORT_FORMAT_UNSUPPORTED.message,
    );
    expect(mocks.detectMaterialImportFormat).toHaveBeenCalledTimes(1);
    expect(mocks.importResumeFile).not.toHaveBeenCalled();
  });

  it("解析器抛出的 6 个 422 类错误与 415 兜底原样透传", async () => {
    const cases: Array<[MaterialImportErrorCode, number]> = [
      ["MATERIAL_IMPORT_PDF_TOO_MANY_PAGES", 422],
      ["MATERIAL_IMPORT_FILE_CORRUPTED", 422],
      ["MATERIAL_IMPORT_PDF_ENCRYPTED", 422],
      ["MATERIAL_IMPORT_NO_TEXT_LAYER", 422],
      ["MATERIAL_IMPORT_CONTENT_TOO_LONG", 422],
      ["MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED", 422],
      ["MATERIAL_IMPORT_FORMAT_UNSUPPORTED", 415],
    ];

    for (const [code, status] of cases) {
      mocks.importResumeFile.mockRejectedValueOnce(
        createMaterialImportError(code),
      );
      const response = await postForm(createResumeForm());
      expect(response.status).toBe(status);

      const body = await readJson<ErrorBody>(response);
      expect(body.error.code).toBe(code);
      expect(body.error.message).toBe(
        MATERIAL_IMPORT_ERROR_DEFINITIONS[code].message,
      );
    }
  });

  it("PDF 解析成功：200、响应通过契约校验、trim 后 fileName 与字节传给解析器", async () => {
    mocks.detectMaterialImportFormat.mockReturnValue("pdf");
    mocks.importResumeFile.mockResolvedValue(pdfResponse);

    const response = await postForm(
      createResumeForm({ fileName: "  我的简历.pdf  " }),
    );
    expect(response.status).toBe(200);

    const body = await readJson<unknown>(response);
    expect(MaterialImportResponseSchema.parse(body)).toEqual(pdfResponse);
    expect(mocks.detectMaterialImportFormat).toHaveBeenCalledWith(
      PDF_BYTES,
    );
    expect(mocks.importResumeFile).toHaveBeenCalledWith({
      fileName: "我的简历.pdf",
      bytes: PDF_BYTES,
      format: "pdf",
    });
  });

  it("DOCX 解析成功：200、pageCount 为 null 且默认标题取自 trim 后文件名", async () => {
    mocks.detectMaterialImportFormat.mockReturnValue("docx");
    mocks.importResumeFile.mockResolvedValue({
      ...docxResponse,
      material: { ...docxResponse.material, title: "我的简历" },
    });

    const response = await postForm(
      createResumeForm({ fileName: "我的简历.docx", bytes: DOCX_BYTES }),
    );
    expect(response.status).toBe(200);

    const body = await readJson<MaterialImportResponse>(response);
    const parsed = MaterialImportResponseSchema.parse(body);
    expect(parsed.meta.format).toBe("docx");
    expect(parsed.meta.pageCount).toBeNull();
    expect(parsed.material.title).toBe("我的简历");
    expect(mocks.importResumeFile).toHaveBeenCalledWith({
      fileName: "我的简历.docx",
      bytes: DOCX_BYTES,
      format: "docx",
    });
  });

  it("解析器返回不符合响应契约时 → 500 INTERNAL_ERROR（不是 422）", async () => {
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mocks.importResumeFile.mockResolvedValue({
      ...pdfResponse,
      meta: {
        ...pdfResponse.meta,
        characterCount: pdfResponse.meta.characterCount + 1,
      },
    });

    const response = await postForm(createResumeForm());
    expect(response.status).toBe(500);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(body.error.message).toBe("服务器内部错误");
    expect(body.error.details).toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("解析超过 10 秒超时 → 504 MATERIAL_IMPORT_TIMEOUT，迟到 resolve 被吞掉", async () => {
    vi.useFakeTimers();
    let resolveParse!: (value: MaterialImportResponse) => void;
    const pending = new Promise<MaterialImportResponse>((resolve) => {
      resolveParse = resolve;
    });
    mocks.importResumeFile.mockReturnValue(pending);

    const responsePromise = postForm(createResumeForm());
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(MATERIAL_IMPORT_LIMITS.parseTimeoutMs);

    const response = await responsePromise;
    expect(response.status).toBe(504);

    const body = await readJson<ErrorBody>(response);
    expect(body.error.code).toBe("MATERIAL_IMPORT_TIMEOUT");
    expect(body.error.message).toBe(
      MATERIAL_IMPORT_ERROR_DEFINITIONS.MATERIAL_IMPORT_TIMEOUT.message,
    );

    resolveParse(pdfResponse);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
  });

  it("超时后迟到的 reject 不会产生未处理拒绝", async () => {
    vi.useFakeTimers();
    let rejectParse!: (reason: unknown) => void;
    const pending = new Promise<MaterialImportResponse>((_, reject) => {
      rejectParse = reject;
    });
    mocks.importResumeFile.mockReturnValue(pending);

    const responsePromise = postForm(createResumeForm());
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(MATERIAL_IMPORT_LIMITS.parseTimeoutMs);

    const response = await responsePromise;
    expect(response.status).toBe(504);

    rejectParse(
      createMaterialImportError("MATERIAL_IMPORT_CONTENT_TOO_LONG"),
    );
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
  });
});
