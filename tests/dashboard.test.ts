import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import { getDashboard } from "@/server/dashboard/service";
import { submitAnswer } from "@/server/interview/operations/answer";
import { createInterview } from "@/server/interview/operations/create";
import { finishInterview } from "@/server/interview/operations/finish";
import { seedDatabase } from "@/server/seed";

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  process.env.LLM_PROVIDER = "mock";
  db = createDatabase(":memory:");
  seedDatabase(db);
});

afterEach(() => {
  db.close();
});

describe("Dashboard 维度趋势", () => {
  it("最多返回最近 8 场报告，每场包含五个唯一且完整的能力维度", async () => {
    for (let index = 0; index < 9; index += 1) {
      const session = createInterview(db, {
        roleSlug: "java-backend",
        difficulty: "mid",
        mode: "practice",
        questionCount: 3,
        durationMinutes: 20,
        focusAreas: [],
      });
      await submitAnswer(db, session.id, {
        content: `第 ${index + 1} 场回答，说明关键机制和边界。`,
        inputMode: "text",
        clientMessageId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      });
      await finishInterview(db, session.id);
    }

    const dashboard = getDashboard(db);
    expect(dashboard.dimensionTrend).toHaveLength(8);
    for (const item of dashboard.dimensionTrend ?? []) {
      expect(item.dimensions).toHaveLength(5);
      expect(new Set(item.dimensions.map((dimension) => dimension.key)).size).toBe(
        5,
      );
    }
  });
});
