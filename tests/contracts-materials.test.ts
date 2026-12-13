import { describe, expect, it } from "vitest";
import {
  CandidateMaterialInputSchema,
  CandidateMaterialsSchema,
  KnowledgeSourceRefSchema,
} from "@/contracts/knowledge";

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
