import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDatabase } from "@/server/db/client";
import { retrieveKnowledge } from "@/server/rag/retriever";
import { findRoleBySlug, listRoles } from "@/server/repositories/role-repository";
import { seedDatabase } from "@/server/seed";

const databases: ReturnType<typeof createDatabase>[] = [];

afterEach(() => {
  for (const db of databases.splice(0)) {
    db.close();
  }
});

describe("岗位知识库 RAG", () => {
  it("将四个岗位及其知识片段写入数据库", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);

    expect(listRoles(db)).toHaveLength(4);
    const count = db
      .prepare("SELECT COUNT(*) AS count FROM knowledge_sources")
      .get() as { count: number };
    expect(count.count).toBeGreaterThanOrEqual(24);
  });

  it("按语义关键词检索到 Spring 事务知识", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);
    const role = findRoleBySlug(db, "java-backend");
    expect(role).not.toBeNull();

    const snippets = retrieveKnowledge(
      db,
      role!.id,
      "Spring 同类方法自调用为什么事务失效",
      3,
    );

    expect(snippets[0]?.title).toContain("Spring 事务");
    expect(snippets[0]?.source).toContain("java-backend.md");
  });

  it("没有任何词面命中时返回空上下文，而不是任意知识", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);
    const role = findRoleBySlug(db, "qa-engineer");

    expect(
      retrieveKnowledge(db, role!.id, "zzzz-not-in-knowledge", 3),
    ).toEqual([]);
  });

  it("知识库文件中每个 ## 章节都会入库，包括每份文件的最后一节", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);

    const slugs = ["java-backend", "web-frontend", "python-algorithm", "qa-engineer"];
    const headingCount = slugs.reduce((total, slug) => {
      const markdown = readFileSync(
        path.join(process.cwd(), "knowledge", `${slug}.md`),
        "utf8",
      );
      return total + (markdown.match(/^##\s+/gm)?.length ?? 0);
    }, 0);

    const count = db
      .prepare("SELECT COUNT(*) AS count FROM knowledge_sources")
      .get() as { count: number };
    expect(count.count).toBe(headingCount);
  });

  it("只包含停用疑问词的查询不作为相关性证据，返回空结果", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);
    const role = findRoleBySlug(db, "java-backend");

    expect(retrieveKnowledge(db, role!.id, "为什么 怎么 如何", 3)).toEqual(
      [],
    );
  });

  it("跨岗位问题不会被本岗位章节误命中", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);
    const role = findRoleBySlug(db, "java-backend");

    expect(
      retrieveKnowledge(
        db,
        role!.id,
        "React 组件列表卡顿怎么优化",
        3,
      ),
    ).toEqual([]);
  });

  it("常见错别字与同义表达能命中对应章节", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    seedDatabase(db);
    const webRole = findRoleBySlug(db, "web-frontend");

    expect(
      retrieveKnowledge(
        db,
        webRole!.id,
        "React 列表卡屯怎么处理",
        3,
      )[0]?.title,
    ).toBe("性能优化");
    expect(
      retrieveKnowledge(
        db,
        webRole!.id,
        "连续 setState 为什么拿到同一个旧值",
        3,
      )[0]?.title,
    ).toBe("React 状态更新");
  });
});
