import { describe, expect, it } from "vitest";
import {
  MATERIAL_DRAFT_STORAGE_KEY,
  clearMaterialDrafts,
  createEmptyMaterialDrafts,
  getFilledMaterialCount,
  getInvalidMaterialKinds,
  getMaterialValidationMessage,
  parseMaterialDrafts,
  persistMaterialDrafts,
  readMaterialDrafts,
  toCandidateMaterials,
} from "@/lib/material-drafts";

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("面试材料草稿", () => {
  it("空材料不改变旧创建流程", () => {
    const drafts = createEmptyMaterialDrafts();

    expect(toCandidateMaterials(drafts)).toEqual([]);
    expect(getInvalidMaterialKinds(drafts)).toEqual([]);
    expect(getMaterialValidationMessage(drafts)).toBeNull();
  });

  it("按契约生成材料数组并去除标题和正文首尾空白", () => {
    const drafts = createEmptyMaterialDrafts();
    drafts.resume = {
      title: " 后端实习简历 ",
      content: " Java 后端项目经历 ",
    };
    drafts.jd = {
      title: "目标 JD",
      content: " Spring Boot、MySQL ",
    };

    expect(getFilledMaterialCount(drafts)).toBe(2);
    expect(toCandidateMaterials(drafts)).toEqual([
      {
        kind: "resume",
        title: "后端实习简历",
        content: "Java 后端项目经历",
      },
      {
        kind: "jd",
        title: "目标 JD",
        content: "Spring Boot、MySQL",
      },
    ]);
  });

  it("只有标题不提交，只有正文时阻止创建面试", () => {
    const drafts = createEmptyMaterialDrafts();
    drafts.project = { title: "校园项目", content: "   " };
    expect(toCandidateMaterials(drafts)).toEqual([]);

    drafts.project = { title: "", content: "负责订单模块" };
    expect(getInvalidMaterialKinds(drafts)).toEqual(["project"]);
    expect(getMaterialValidationMessage(drafts)).toContain("项目材料");
  });

  it("恢复正常草稿并忽略损坏的本地数据", () => {
    const drafts = createEmptyMaterialDrafts();
    drafts.resume = { title: "简历", content: "项目 A" };

    expect(parseMaterialDrafts(JSON.stringify(drafts))).toEqual(drafts);
    expect(parseMaterialDrafts("{broken")).toEqual(
      createEmptyMaterialDrafts(),
    );
    expect(
      parseMaterialDrafts(
        JSON.stringify({
          resume: { title: "x".repeat(61), content: "正文" },
        }),
      ),
    ).toEqual(createEmptyMaterialDrafts());
  });

  it("持久化草稿，并在清空后移除本地存储", () => {
    const storage = createStorage();
    const drafts = createEmptyMaterialDrafts();
    drafts.jd = { title: "目标 JD", content: "岗位职责" };

    persistMaterialDrafts(storage, drafts);
    expect(readMaterialDrafts(storage)).toEqual(drafts);

    clearMaterialDrafts(storage);
    expect(storage.values.has(MATERIAL_DRAFT_STORAGE_KEY)).toBe(false);
  });
});
