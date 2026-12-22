import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { afterEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import { findRoleBySlug } from "@/server/repositories/role-repository";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { seedDatabase } from "@/server/seed";

interface GoldQuery {
  id: string;
  roleSlug: string;
  query: string;
  category: string;
  shape?: string;
  expectedChapterIds: string[];
  acceptableChapterIds: string[];
  irrelevantChapterIds: string[];
  expectedEmpty: boolean;
}

interface GoldSet {
  version: number;
  knowledgeBaseCommit: string;
  queryCount: number;
  queries: GoldQuery[];
}

const goldPath = path.join(process.cwd(), "tests", "rag-eval", "gold-set.json");
const gold = JSON.parse(readFileSync(goldPath, "utf8")) as GoldSet;

const databases: ReturnType<typeof createDatabase>[] = [];

afterEach(() => {
  for (const db of databases.splice(0)) {
    db.close();
  }
});

function percentile(values: number[], p: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((sorted.length * p) / 100) - 1),
  );
  return sorted[index];
}

describe("Issue #37 检索基线评估", () => {
  it("金标集标签都能映射到当前知识库章节", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);

    expect(gold.version).toBe(3);
    expect(gold.knowledgeBaseCommit).toBe("df6da00");
    expect(gold.queryCount).toBe(80);
    expect(gold.queries).toHaveLength(80);

    const known = new Set(
      (
        db.prepare("SELECT id FROM knowledge_sources").all() as Array<{
          id: string;
        }>
      ).map((row) => row.id),
    );

    for (const query of gold.queries) {
      for (const id of [
        ...query.expectedChapterIds,
        ...query.acceptableChapterIds,
        ...query.irrelevantChapterIds,
      ]) {
        expect(known.has(id), `${query.id} 引用了不存在的章节 ${id}`).toBe(true);
      }
    }

    expect(gold.queries.filter((query) => query.expectedEmpty)).toHaveLength(16);
    expect(gold.queries.filter((query) => query.expectedEmpty === false)).toHaveLength(
      64,
    );
    expect(
      gold.queries.filter((query) => query.category === "multi-source"),
    ).toHaveLength(7);
    const production = gold.queries.filter((query) =>
      query.category.startsWith("production-"),
    );
    expect(production).toHaveLength(12);
    expect(
      production.filter((query) => query.shape === "question+referencePoints"),
    ).toHaveLength(4);
    expect(
      production.filter((query) => query.shape === "question+answer"),
    ).toHaveLength(4);
    expect(
      production.filter((query) => query.shape === "all-answers"),
    ).toHaveLength(4);

    const allAnswers = gold.queries.filter(
      (query) => query.category === "production-all-answers",
    );
    for (const query of allAnswers) {
      expect(
        query.expectedChapterIds.length + query.acceptableChapterIds.length,
        `${query.id} 的 all-answers 应同时标注主期望和可接受主题`,
      ).toBeGreaterThanOrEqual(3);
      expect(
        new Set([
          ...query.expectedChapterIds,
          ...query.acceptableChapterIds,
          ...query.irrelevantChapterIds,
        ]).size,
        `${query.id} 的 expected/acceptable/irrelevant 不应重叠`,
      ).toBe(
        query.expectedChapterIds.length +
          query.acceptableChapterIds.length +
          query.irrelevantChapterIds.length,
      );
    }
  });

  it("记录当前词法检索的 Phase 2 标签审计修订基线", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);

    const categoryCounts = new Map<string, number>();
    const latencies: number[] = [];
    let answerable = 0;
    let negative = 0;
    let strictHit1 = 0;
    let strictHit3 = 0;
    let relaxedHit1 = 0;
    let relaxedHit3 = 0;
    let strictMrr = 0;
    let relaxedMrr = 0;
    let multiSource = 0;
    let multiSourceAllAt3 = 0;
    let returnedTotal = 0;
    let irrelevantReturned = 0;
    let crossRoleLeakage = 0;
    let negativeFalsePositive = 0;
    const negativeFalsePositiveIds: string[] = [];
    const missedAt1Ids: string[] = [];
    const multiSourceMissingAt3Ids: string[] = [];

    for (const query of gold.queries) {
      categoryCounts.set(
        query.category,
        (categoryCounts.get(query.category) ?? 0) + 1,
      );

      const role = findRoleBySlug(db, query.roleSlug);
      expect(role, `未找到岗位 ${query.roleSlug}`).not.toBeNull();

      const started = performance.now();
      const results = retrieveKnowledge(db, role!.id, query.query, 3);
      latencies.push(performance.now() - started);

      returnedTotal += results.length;
      irrelevantReturned += results.filter((result) =>
        query.irrelevantChapterIds.includes(result.id),
      ).length;
      crossRoleLeakage += results.filter(
        (result) => result.roleId !== role!.id,
      ).length;

      const expectedSet = new Set(query.expectedChapterIds);
      const relevantSet = new Set([
        ...query.expectedChapterIds,
        ...query.acceptableChapterIds,
      ]);
      const top1 = results.slice(0, 1);
      const top3 = results.slice(0, 3);

      if (query.expectedEmpty) {
        negative += 1;
        if (results.length > 0) {
          negativeFalsePositive += 1;
          negativeFalsePositiveIds.push(query.id);
        }
        continue;
      }

      answerable += 1;
      if (!top1.some((result) => expectedSet.has(result.id))) {
        missedAt1Ids.push(query.id);
      }
      if (top1.some((result) => expectedSet.has(result.id))) strictHit1 += 1;
      if (top3.some((result) => expectedSet.has(result.id))) strictHit3 += 1;
      if (top1.some((result) => relevantSet.has(result.id))) relaxedHit1 += 1;
      if (top3.some((result) => relevantSet.has(result.id))) relaxedHit3 += 1;

      const strictRank = results.findIndex((result) => expectedSet.has(result.id));
      const relaxedRank = results.findIndex((result) => relevantSet.has(result.id));
      if (strictRank >= 0) strictMrr += 1 / (strictRank + 1);
      if (relaxedRank >= 0) relaxedMrr += 1 / (relaxedRank + 1);

      if (query.category === "multi-source") {
        multiSource += 1;
        if (
          query.expectedChapterIds.every((id) =>
            top3.some((result) => result.id === id),
          )
        ) {
          multiSourceAllAt3 += 1;
        } else {
          multiSourceMissingAt3Ids.push(query.id);
        }
      }
    }

    const metrics = {
      queryCount: gold.queries.length,
      answerableQueries: answerable,
      negativeQueries: negative,
      byCategory: Object.fromEntries([...categoryCounts.entries()].sort()),
      strict: {
        hitAt1: answerable ? strictHit1 / answerable : 0,
        hitAt3: answerable ? strictHit3 / answerable : 0,
        mrr: answerable ? strictMrr / answerable : 0,
      },
      relaxed: {
        hitAt1: answerable ? relaxedHit1 / answerable : 0,
        hitAt3: answerable ? relaxedHit3 / answerable : 0,
        mrr: answerable ? relaxedMrr / answerable : 0,
      },
      multiSource: {
        queries: multiSource,
        allExpectedAt3: multiSource ? multiSourceAllAt3 / multiSource : 0,
      },
      irrelevantInjectionRate: returnedTotal
        ? irrelevantReturned / returnedTotal
        : 0,
      crossRoleLeakageRate: returnedTotal ? crossRoleLeakage / returnedTotal : 0,
      noAnswerFalsePositiveRate: negative ? negativeFalsePositive / negative : 0,
      negativeFalsePositiveIds,
      missedAt1Ids,
      multiSourceMissingAt3Ids,
      latencyMs: {
        median: percentile(latencies, 50),
        p95: percentile(latencies, 95),
        max: Math.max(...latencies),
      },
      knowledgeBaseCommit: gold.knowledgeBaseCommit,
    };

    console.log("RAG_EVAL_BASELINE=" + JSON.stringify(metrics, null, 2));

    expect(answerable).toBe(64);
    expect(negative).toBe(16);
    expect(metrics.crossRoleLeakageRate).toBe(0);
  });
});
