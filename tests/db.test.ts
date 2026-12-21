import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { createDatabase, migrate } from "@/server/db/client";
import { transaction } from "@/server/db/helpers";
import { migrations } from "@/server/db/schema";
import { findSessionById } from "@/server/repositories/session-repository";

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

    expect(versions).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
      { version: 4 },
    ]);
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

  it("数据库从旧版本升级成功并补齐材料和暂停列", () => {
    const db = new DatabaseSync(":memory:");
    databases.push(db);
    applyMigrationsUpTo(db, 2);

    const before = db
      .prepare("PRAGMA table_info(interview_sessions)")
      .all() as { name: string }[];
    expect(before.map((column) => column.name)).not.toContain("materials_json");
    expect(before.map((column) => column.name)).not.toContain("paused_at");

    migrate(db, ":memory:");

    const after = db
      .prepare("PRAGMA table_info(interview_sessions)")
      .all() as { name: string }[];
    expect(after.map((column) => column.name)).toContain("materials_json");
    expect(after.map((column) => column.name)).toContain("paused_at");
    expect(after.map((column) => column.name)).toContain(
      "paused_duration_ms",
    );

    const versions = (
      db.prepare("SELECT version FROM schema_migrations").all() as {
        version: number;
      }[]
    ).map((row) => row.version);
    expect(versions).toEqual([1, 2, 3, 4]);
  });

  it("重复执行 v3 迁移不会报错且不会重复记录版本", () => {
    const db = createDatabase(":memory:");
    databases.push(db);

    expect(() => migrate(db, ":memory:")).not.toThrow();

    const v3Rows = db
      .prepare("SELECT version FROM schema_migrations WHERE version = 3")
      .all() as { version: number }[];
    expect(v3Rows).toHaveLength(1);
  });

  it("历史旧会话行缺少材料字段时仍可正常读取", () => {
    const db = new DatabaseSync(":memory:");
    databases.push(db);
    applyMigrationsUpTo(db, 2);

    db.exec(
      `INSERT INTO roles VALUES (
        'role-legacy', 'legacy-role', '旧岗位', '旧岗', '历史数据', 'icon',
        '#000000', '[]', '[]', 30, '2026-01-01T00:00:00.000Z'
      )`,
    );
    db.prepare(
      `INSERT INTO interview_sessions (
        id, role_id, title, mode, status, difficulty, interviewer_tone,
        question_count, current_question_index, duration_minutes,
        elapsed_seconds, overall_score, plan_json, started_at, completed_at,
        version, processing_client_message_id, processing_claimed_at,
        finishing_token, finishing_started_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "session-legacy",
      "role-legacy",
      "历史面试",
      "practice",
      "completed",
      "mid",
      "neutral",
      1,
      1,
      30,
      120,
      80,
      "[]",
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:30:00.000Z",
      0,
      null,
      null,
      null,
      null,
    );

    migrate(db, ":memory:");

    const session = findSessionById(db, "session-legacy");
    expect(session).not.toBeNull();
    expect(session?.materials).toEqual([]);
  });
});

/** 模拟停留在指定版本的旧数据库：只执行到 maxVersion 的迁移并写入版本记录。 */
function applyMigrationsUpTo(db: DatabaseSync, maxVersion: number) {
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`);
  for (const migration of migrations) {
    if (migration.version > maxVersion) {
      continue;
    }
    db.exec(migration.statements.join("\n"));
    db.prepare(
      "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
    ).run(migration.version, migration.name, new Date().toISOString());
  }
}
