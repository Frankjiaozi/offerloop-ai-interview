import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MaterialInputSection } from "@/components/interview/material-input-section";
import type { MaterialDraftsController } from "@/components/interview/use-material-drafts";
import {
  createEmptyMaterialDrafts,
  getFilledMaterialCount,
  getInvalidMaterialKinds,
  getMaterialValidationMessage,
  toCandidateMaterials,
} from "@/lib/material-drafts";

describe("个性化材料输入区", () => {
  it("渲染三类材料、计数和清空入口", () => {
    const drafts = createEmptyMaterialDrafts();
    drafts.resume = { title: "我的简历", content: "Java 后端项目经历" };
    const controller: MaterialDraftsController = {
      drafts,
      filledCount: getFilledMaterialCount(drafts),
      invalidKinds: getInvalidMaterialKinds(drafts),
      hasDrafts: true,
      validationMessage: getMaterialValidationMessage(drafts),
      materials: toCandidateMaterials(drafts),
      updateDraft: () => undefined,
      clear: () => undefined,
    };

    const html = renderToStaticMarkup(
      <MaterialInputSection controller={controller} />,
    );

    expect(html).toContain("个性化材料");
    expect(html).toContain("简历");
    expect(html).toContain("目标 JD");
    expect(html).toContain("项目材料");
    expect(html).toContain("1/3 已填写");
    expect(html).toContain("清空材料");
    expect(html).toContain("我的简历");
    expect(html).toContain("Java 后端项目经历");
  });

  it("正文存在但标题为空时显示行内错误", () => {
    const drafts = createEmptyMaterialDrafts();
    drafts.jd.content = "目标岗位职责";
    const controller: MaterialDraftsController = {
      drafts,
      filledCount: getFilledMaterialCount(drafts),
      invalidKinds: getInvalidMaterialKinds(drafts),
      hasDrafts: true,
      validationMessage: getMaterialValidationMessage(drafts),
      materials: toCandidateMaterials(drafts),
      updateDraft: () => undefined,
      clear: () => undefined,
    };

    const html = renderToStaticMarkup(
      <MaterialInputSection controller={controller} />,
    );

    expect(html).toContain("填写正文时，请同时填写材料标题");
    expect(html).toContain('aria-invalid="true"');
  });
});
