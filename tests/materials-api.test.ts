import { afterEach, describe, expect, it, vi } from "vitest";
import { MATERIAL_IMPORT_LIMITS } from "@/contracts/materials";
import {
  getResumeImportFileError,
  materialsApi,
} from "@/lib/api/materials";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("简历材料导入客户端", () => {
  it("按扩展名和大小做上传前校验", () => {
    expect(
      getResumeImportFileError(
        new File(["pdf"], "后端开发简历.PDF", {
          type: "application/pdf",
        }),
      ),
    ).toBeNull();
    expect(
      getResumeImportFileError(
        new File(["docx"], "项目经历.DOCX"),
      ),
    ).toBeNull();
    expect(
      getResumeImportFileError(new File(["text"], "简历.txt")),
    ).toContain("仅支持 PDF");
    expect(
      getResumeImportFileError(
        new File(
          [new Uint8Array(MATERIAL_IMPORT_LIMITS.maxFileBytes + 1)],
          "超大简历.pdf",
        ),
      ),
    ).toContain("10 MB");
  });

  it("以 multipart 表单上传简历并解析响应契约", async () => {
    const responsePayload = {
      material: {
        kind: "resume",
        title: "后端开发简历",
        content: "林晓，Java 后端开发工程师。",
      },
      meta: {
        format: "pdf",
        fileName: "后端开发简历.pdf",
        pageCount: 2,
        characterCount: "林晓，Java 后端开发工程师。".length,
      },
    };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(responsePayload),
    );
    const file = new File(["%PDF-1.4"], "后端开发简历.pdf", {
      type: "application/pdf",
    });

    const result = await materialsApi.importResume(file);

    expect(result).toEqual(responsePayload);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/materials/import");
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
    });
    const form = init?.body as FormData;
    expect(form.get("kind")).toBe("resume");
    expect(form.get("file")).toBe(file);
  });

  it("透传服务端解析错误供页面直接展示", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        {
          error: {
            code: "MATERIAL_IMPORT_NO_TEXT_LAYER",
            message: "未能从文件中提取到可用文本",
          },
        },
        { status: 422 },
      ),
    );
    const file = new File(["scan"], "扫描件.pdf", {
      type: "application/pdf",
    });

    await expect(materialsApi.importResume(file)).rejects.toMatchObject({
      code: "MATERIAL_IMPORT_NO_TEXT_LAYER",
      status: 422,
      message: "未能从文件中提取到可用文本",
    });
  });
});
