// @vitest-environment jsdom

import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MaterialInputSection } from "@/components/interview/material-input-section";
import type { MaterialDraftsController } from "@/components/interview/use-material-drafts";
import {
  createEmptyMaterialDrafts,
  getFilledMaterialCount,
  getInvalidMaterialKinds,
  getMaterialValidationMessage,
  hasAnyMaterialDraft,
  toCandidateMaterials,
  type MaterialDraftMap,
} from "@/lib/material-drafts";

const materialsApiMock = vi.hoisted(() => ({
  importResume: vi.fn(),
}));

vi.mock("@/lib/api/materials", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/api/materials")>();
  return {
    ...actual,
    materialsApi: materialsApiMock,
  };
});

function MaterialHarness() {
  const [drafts, setDrafts] = useState(createEmptyMaterialDrafts);
  const controller: MaterialDraftsController = {
    drafts,
    filledCount: getFilledMaterialCount(drafts),
    invalidKinds: getInvalidMaterialKinds(drafts),
    hasDrafts: hasAnyMaterialDraft(drafts),
    validationMessage: getMaterialValidationMessage(drafts),
    materials: toCandidateMaterials(drafts),
    updateDraft(kind, patch) {
      setDrafts((current: MaterialDraftMap) => ({
        ...current,
        [kind]: {
          ...current[kind],
          ...patch,
        },
      }));
    },
    clear() {
      setDrafts(createEmptyMaterialDrafts());
    },
  };

  return <MaterialInputSection controller={controller} />;
}

function chooseFile(input: HTMLElement, file: File) {
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [file],
  });
  fireEvent.change(input);
}

describe("简历文件导入交互", () => {
  beforeEach(() => {
    materialsApiMock.importResume.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("上传 PDF 后回填简历标题、正文并展示解析元数据", async () => {
    const content = "林晓，Java 后端开发工程师。";
    materialsApiMock.importResume.mockResolvedValue({
      material: {
        kind: "resume",
        title: "后端开发简历",
        content,
      },
      meta: {
        format: "pdf",
        fileName: "后端开发简历.pdf",
        pageCount: 2,
        characterCount: content.length,
      },
    });
    render(<MaterialHarness />);
    const file = new File(["%PDF-1.4"], "后端开发简历.pdf", {
      type: "application/pdf",
    });

    chooseFile(screen.getByLabelText("选择简历文件"), file);

    await waitFor(() =>
      expect(materialsApiMock.importResume).toHaveBeenCalledWith(file),
    );
    expect(
      (document.getElementById("material-resume-title") as HTMLInputElement)
        .value,
    ).toBe("后端开发简历");
    expect(
      (
        document.getElementById(
          "material-resume-content",
        ) as HTMLTextAreaElement
      ).value,
    ).toBe(content);
    expect(screen.getByRole("status").textContent).toContain(
      `PDF · 2 页 · ${content.length} 字符`,
    );
  });

  it("服务端解析失败时保留草稿并展示可操作错误", async () => {
    materialsApiMock.importResume.mockRejectedValue(
      new Error("暂不支持加密的 PDF 文件，请移除密码保护后重试"),
    );
    render(<MaterialHarness />);
    const file = new File(["encrypted"], "加密简历.pdf", {
      type: "application/pdf",
    });

    chooseFile(screen.getByLabelText("选择简历文件"), file);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "暂不支持加密的 PDF 文件",
    );
    expect(
      (
        document.getElementById(
          "material-resume-content",
        ) as HTMLTextAreaElement
      ).value,
    ).toBe("");
  });
});
