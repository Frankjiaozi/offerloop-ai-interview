import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { migrations } from "./schema";

export type AppDatabase = DatabaseSync;

let singleton: AppDatabase | null = null;

function resolveDatabasePath() {
  const configured = process.env.DATABASE_PATH ?? "./data/offerloop.db";
  return configured === ":memory:"
    ? configured
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

export function migrate(db: AppDatabase, databasePath = ":memory:") {
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  if (databasePath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL");
  }

  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`);

  for (const migration of migrations) {
    const existing = db
      .prepare("SELECT version FROM schema_migrations WHERE version = ?")
      .get(migration.version);
    if (existing) {
      continue;
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      const rechecked = db
        .prepare("SELECT version FROM schema_migrations WHERE version = ?")
        .get(migration.version);
      if (!rechecked) {
        db.exec(migration.statements.join("\n"));
        db.prepare(
          "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        ).run(migration.version, migration.name, new Date().toISOString());
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

export function createDatabase(databasePath = resolveDatabasePath()) {
  if (databasePath !== ":memory:") {
    mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new DatabaseSync(databasePath);
  migrate(db, databasePath);
  return db;
}

export function getDatabase() {
  if (!singleton) {
    singleton = createDatabase();
  }
  return singleton;
}

export function closeDatabase() {
  singleton?.close();
  singleton = null;
}
