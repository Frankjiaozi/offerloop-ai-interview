import { afterEach, describe, expect, it } from "vitest";
import { createDatabase, migrate } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";

const databases: ReturnType<typeof createDatabase>[] = [];

afterEach(() => {
  for (const db of databases.splice(0)) {
    db.close();
  }
});

describe("SQLite 数据层", () => {
  it("可以在内存中初始化完整表结构", () => {
    const db = createDatabase(":memory:");
    databases.push(db);

    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .all() as { name: string }[];
    const names = tables.map((table) => table.name);

    expect(names).toEqual(
      expect.arrayContaining([
        "roles",
        "questions",
        "knowledge_sources",
        "interview_sessions",
        "interview_messages",
        "interview_reports",
      ]),
    );
  });

  it("记录迁移版本且重复初始化保持幂等", () => {
    const db = createDatabase(":memory:");
    databases.push(db);
    migrate(db, ":memory:");

    const versions = db
      .prepare("SELECT version FROM schema_migrations")
      .all() as { version: number }[];

    expect(versions).toEqual([{ version: 1 }, { version: 2 }]);
  });

  it("事务失败时回滚写入", () => {
    const db = createDatabase(":memory:");
    databases.push(db);

    expect(() =>
      transaction(db, () => {
        db.exec(
          `INSERT INTO roles VALUES (
            'role-2', 'web-frontend', 'Web 前端', '前端', 'desc', 'browser',
            '#146b4f', '[]', '[]', 30, '2026-01-01T00:00:00Z'
          )`,
        );
        throw new Error("expected failure");
      }),
    ).toThrow("expected failure");

    const count = db.prepare("SELECT COUNT(*) AS count FROM roles").get() as {
      count: number;
    };
    expect(count.count).toBe(0);
  });

  it("拒绝会破坏事务边界的异步回调", () => {
    const db = createDatabase(":memory:");
    databases.push(db);

    expect(() =>
      transaction(db, async () => {
        await Promise.resolve();
      }),
    ).toThrow("同步函数");
  });
});
