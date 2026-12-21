import { describe, expect, it } from "vitest";
import {
  CandidateMaterialInputSchema,
  CandidateMaterialsSchema,
  KnowledgeSourceRefSchema,
} from "@/contracts/knowledge";
import {
  MATERIAL_IMPORT_ERROR_CODES,
  MATERIAL_IMPORT_ERROR_DEFINITIONS,
  MATERIAL_IMPORT_LIMITS,
  MaterialImportFileSchema,
  MaterialImportRequestSchema,
  MaterialImportResponseSchema,
  MaterialImportUploadSchema,
  defaultMaterialImportTitle,
  materialImportFormatFromFileName,
} from "@/contracts/materials";
import { AppError, createMaterialImportError } from "@/server/errors";

describe("候选人材料契约", () => {
  it("接受三种合法的材料类型", () => {
    for (const kind of ["resume", "jd", "project"] as const) {
      const parsed = CandidateMaterialInputSchema.parse({
        kind,
        title: "示例",
        content: "内容",
      });
      expect(parsed.kind).toBe(kind);
    }
  });

  it("拒绝未知类型、空标题和超长内容", () => {
    expect(() =>
      CandidateMaterialInputSchema.parse({ kind: "other", title: "a", content: "b" }),
    ).toThrow();
    expect(() =>
      CandidateMaterialInputSchema.parse({ kind: "resume", title: "  ", content: "b" }),
    ).toThrow();
    expect(() =>
      CandidateMaterialInputSchema.parse({
        kind: "resume",
        title: "a",
        content: "x".repeat(20001),
      }),
    ).toThrow();
  });

  it("最多接受三份材料，缺省为空数组", () => {
    expect(CandidateMaterialsSchema.parse(undefined)).toEqual([]);
    const three = Array.from({ length: 3 }, () => ({
      kind: "resume" as const,
      title: "t",
      content: "c",
    }));
    expect(CandidateMaterialsSchema.parse(three)).toHaveLength(3);
    expect(() =>
      CandidateMaterialsSchema.parse([...three, three[0]]),
    ).toThrow();
  });

  it("旧报告的知识来源缺少 type 时按 knowledge 兼容", () => {
    const parsed = KnowledgeSourceRefSchema.parse({
      id: "k1",
      title: "Spring 事务",
      source: "knowledge/java-backend.md",
      excerpt: "片段",
    });
    expect(parsed.type).toBe("knowledge");
  });

  it("材料来源可以标记为 material", () => {
    const parsed = KnowledgeSourceRefSchema.parse({
      id: "m1",
      title: "简历：订单系统",
      source: "materials",
      excerpt: "片段",
      type: "material",
    });
    expect(parsed.type).toBe("material");
  });
});

describe("简历材料导入契约", () => {
  const resumeContent = "教育经历\n负责订单模块与缓存优化。";

  it("冻结导入限制与首版仅支持 resume", () => {
    expect(MATERIAL_IMPORT_LIMITS).toEqual({
      maxFileBytes: 10 * 1024 * 1024,
      maxPdfPages: 30,
      maxContentChars: 20000,
      parseTimeoutMs: 10_000,
      maxDecompressedBytes: 50 * 1024 * 1024,
      maxCompressionRatio: 100,
      maxArchiveEntries: 256,
      maxFileNameChars: 255,
    });

    expect(MaterialImportRequestSchema.parse({ kind: "resume" })).toEqual({
      kind: "resume",
    });
    expect(() =>
      MaterialImportRequestSchema.parse({ kind: "jd" }),
    ).toThrow();
    expect(() =>
      MaterialImportRequestSchema.parse({ kind: "project" }),
    ).toThrow();
    expect(() => MaterialImportRequestSchema.parse({})).toThrow();
  });

  it("校验上传文件元数据的大小与文件名长度", () => {
    const file = {
      fileName: "后端开发实习简历.pdf",
      sizeBytes: 1024,
    };
    expect(
      MaterialImportUploadSchema.parse({ kind: "resume", file }),
    ).toEqual({ kind: "resume", file });

    expect(
      MaterialImportFileSchema.parse({
        fileName: "resume.pdf",
        sizeBytes: MATERIAL_IMPORT_LIMITS.maxFileBytes,
      }).sizeBytes,
    ).toBe(10 * 1024 * 1024);

    expect(() =>
      MaterialImportFileSchema.parse({
        fileName: "resume.pdf",
        sizeBytes: MATERIAL_IMPORT_LIMITS.maxFileBytes + 1,
      }),
    ).toThrow();
    expect(() =>
      MaterialImportFileSchema.parse({
        fileName: "resume.pdf",
        sizeBytes: 0,
      }),
    ).toThrow();
    expect(() =>
      MaterialImportFileSchema.parse({
        fileName: "   ",
        sizeBytes: 1024,
      }),
    ).toThrow();
    expect(() =>
      MaterialImportUploadSchema.parse({
        kind: "resume",
        file: { fileName: "很".repeat(256) + ".pdf", sizeBytes: 1024 },
      }),
    ).toThrow();
  });

  it("合法 PDF/DOCX 导入结果可回填现有材料草稿结构", () => {
    const pdf = MaterialImportResponseSchema.parse({
      material: {
        kind: "resume",
        title: "后端开发实习简历",
        content: resumeContent,
      },
      meta: {
        format: "pdf",
        fileName: "后端开发实习简历.pdf",
        pageCount: 2,
        characterCount: resumeContent.length,
      },
    });
    expect(pdf.material.kind).toBe("resume");
    expect(pdf.meta.pageCount).toBe(2);

    const docx = MaterialImportResponseSchema.parse({
      material: {
        kind: "resume",
        title: "后端开发实习简历",
        content: resumeContent,
      },
      meta: {
        format: "docx",
        fileName: "后端开发实习简历.docx",
        pageCount: null,
        characterCount: resumeContent.length,
      },
    });
    expect(docx.meta.pageCount).toBeNull();

    const threeMaterials = CandidateMaterialsSchema.parse(
      Array.from({ length: 3 }, () => pdf.material),
    );
    expect(threeMaterials).toHaveLength(3);
    expect(() =>
      CandidateMaterialsSchema.parse([pdf.material, pdf.material, pdf.material, pdf.material]),
    ).toThrow();
  });

  it("复用材料约束：title 1～60、content 1～20000，超限拒绝而非截断", () => {
    const base = {
      material: {
        kind: "resume" as const,
        title: "我的简历",
        content: "x".repeat(20000),
      },
      meta: {
        format: "pdf" as const,
        fileName: "resume.pdf",
        pageCount: 1,
        characterCount: 20000,
      },
    };
    expect(MaterialImportResponseSchema.parse(base).material.content).toHaveLength(
      20000,
    );
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...base,
        meta: { ...base.meta, characterCount: 20000 },
        material: { ...base.material, content: "x".repeat(20001) },
      }),
    ).toThrow();
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...base,
        material: { ...base.material, content: "   " },
      }),
    ).toThrow();
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...base,
        material: { ...base.material, title: "很".repeat(61) },
      }),
    ).toThrow();
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...base,
        material: { ...base.material, kind: "jd" },
      }),
    ).toThrow();
  });

  it("校验导入结果元数据一致性", () => {
    const valid = {
      material: {
        kind: "resume" as const,
        title: "我的简历",
        content: resumeContent,
      },
      meta: {
        format: "pdf" as const,
        fileName: "resume.pdf",
        pageCount: 2,
        characterCount: resumeContent.length,
      },
    };

    expect(() =>
      MaterialImportResponseSchema.parse({
        ...valid,
        meta: { ...valid.meta, characterCount: 1 },
      }),
    ).toThrow("characterCount 必须等于提取正文的字符数");
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...valid,
        meta: { ...valid.meta, pageCount: 31 },
      }),
    ).toThrow();
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...valid,
        meta: { ...valid.meta, pageCount: null },
      }),
    ).toThrow("PDF 导入结果必须提供页数");
    expect(() =>
      MaterialImportResponseSchema.parse({
        ...valid,
        meta: { ...valid.meta, format: "docx" },
      }),
    ).toThrow("DOCX 导入结果不提供页数");
  });

  it("错误码覆盖七类解析失败并映射到 AppError", () => {
    expect(MATERIAL_IMPORT_ERROR_CODES).toEqual([
      "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
      "MATERIAL_IMPORT_FILE_TOO_LARGE",
      "MATERIAL_IMPORT_PDF_TOO_MANY_PAGES",
      "MATERIAL_IMPORT_FILE_CORRUPTED",
      "MATERIAL_IMPORT_PDF_ENCRYPTED",
      "MATERIAL_IMPORT_NO_TEXT_LAYER",
      "MATERIAL_IMPORT_CONTENT_TOO_LONG",
      "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
      "MATERIAL_IMPORT_TIMEOUT",
    ]);

    for (const code of MATERIAL_IMPORT_ERROR_CODES) {
      const definition = MATERIAL_IMPORT_ERROR_DEFINITIONS[code];
      expect(definition.status).toBeGreaterThanOrEqual(400);
      expect(definition.status).toBeLessThan(600);
      expect(definition.message.length).toBeGreaterThan(0);

      const error = createMaterialImportError(code);
      expect(error).toBeInstanceOf(AppError);
      expect(error.code).toBe(code);
      expect(error.message).toBe(definition.message);
      expect(error.status).toBe(definition.status);
    }

    expect(createMaterialImportError("MATERIAL_IMPORT_FORMAT_UNSUPPORTED").status).toBe(415);
    expect(createMaterialImportError("MATERIAL_IMPORT_FILE_TOO_LARGE").status).toBe(413);
    expect(createMaterialImportError("MATERIAL_IMPORT_TIMEOUT").status).toBe(504);
    expect(
      createMaterialImportError("MATERIAL_IMPORT_CONTENT_TOO_LONG", "自定义提示")
        .message,
    ).toBe("自定义提示");
  });

  it("文件名只作格式提示与默认标题来源，不作为真实格式校验", () => {
    expect(materialImportFormatFromFileName("简历.PDF")).toBe("pdf");
    expect(materialImportFormatFromFileName("C:\\tmp\\简历.docx")).toBe("docx");
    expect(materialImportFormatFromFileName("简历.doc")).toBeNull();
    expect(materialImportFormatFromFileName("简历.txt")).toBeNull();
    expect(materialImportFormatFromFileName("简历")).toBeNull();

    expect(defaultMaterialImportTitle("C:\\tmp\\后端开发实习简历.pdf")).toBe(
      "后端开发实习简历",
    );
    expect(defaultMaterialImportTitle("project.v2.DOCX")).toBe("project.v2");
    expect(defaultMaterialImportTitle(".pdf")).toBe("简历");
    expect(defaultMaterialImportTitle("很".repeat(80) + ".pdf")).toHaveLength(60);
    expect(CandidateMaterialInputSchema.parse({
      kind: "resume",
      title: defaultMaterialImportTitle("很".repeat(80) + ".pdf"),
      content: "正文",
    }).title).toHaveLength(60);
  });
});
