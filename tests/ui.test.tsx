import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScoreRing } from "@/components/score-ring";
import { isImeComposing } from "@/lib/keyboard";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
  pendingAnswerKey,
} from "@/lib/pending-answer";
import { roles } from "@/server/data/roles";

describe("前端基础展示组件", () => {
  it("分数环能够渲染整数分数和语义标签", () => {
    const html = renderToStaticMarkup(
      <ScoreRing score={86.7} label="综合能力" />,
    );
    expect(html).toContain("87");
    expect(html).toContain("综合能力");
    expect(html).toContain("aria-label");
  });

  it("四个岗位具有面向学生的稳定名称", () => {
    expect(roles).toHaveLength(4);
    expect(roles.map((role) => role.name)).toContain("Java 后端工程师");
  });

  it("中文输入法组合态不会触发发送或搜索", () => {
    expect(isImeComposing({ nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ keyCode: 229 })).toBe(true);
    expect(isImeComposing({ nativeEvent: { isComposing: false } })).toBe(false);
  });

  it("失败重试复用同一回答幂等键，成功后清理", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };
    const first = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-1",
    );
    const retry = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-2",
    );

    expect(first).toBe("id-1");
    expect(retry).toBe("id-1");
    clearPendingAnswerId(storage, "session-1");
    expect(values.has(pendingAnswerKey("session-1"))).toBe(false);
  });
});
