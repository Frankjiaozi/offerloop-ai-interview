export interface Migration {
  version: number;
  name: string;
  statements: readonly string[];
}

export const migrations: readonly Migration[] = [
  {
    version: 1,
    name: "initial_schema",
    statements: [
      `CREATE TABLE IF NOT EXISTS roles (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        short_name TEXT NOT NULL,
        description TEXT NOT NULL,
        icon TEXT NOT NULL,
        accent TEXT NOT NULL,
        competencies_json TEXT NOT NULL,
        interview_focus_json TEXT NOT NULL,
        recommended_minutes INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        prompt TEXT NOT NULL,
        intent TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        follow_ups_json TEXT NOT NULL,
        reference_points_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_questions_role ON questions(role_id);`,
      `CREATE TABLE IF NOT EXISTS knowledge_sources (
        id TEXT PRIMARY KEY,
        role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        source TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_knowledge_role ON knowledge_sources(role_id);`,
      `CREATE TABLE IF NOT EXISTS interview_sessions (
        id TEXT PRIMARY KEY,
        role_id TEXT NOT NULL REFERENCES roles(id),
        title TEXT NOT NULL,
        mode TEXT NOT NULL,
        status TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        interviewer_tone TEXT NOT NULL,
        question_count INTEGER NOT NULL,
        current_question_index INTEGER NOT NULL DEFAULT 0,
        duration_minutes INTEGER NOT NULL,
        elapsed_seconds INTEGER NOT NULL DEFAULT 0,
        overall_score REAL,
        plan_json TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_started ON interview_sessions(started_at DESC);`,
      `CREATE TABLE IF NOT EXISTS interview_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
        sequence_no INTEGER NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        input_mode TEXT,
        question_id TEXT,
        client_message_id TEXT,
        is_follow_up INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE(session_id, sequence_no),
        UNIQUE(session_id, client_message_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_messages_session ON interview_messages(session_id, sequence_no);`,
      `CREATE TABLE IF NOT EXISTS interview_reports (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL UNIQUE REFERENCES interview_sessions(id) ON DELETE CASCADE,
        report_json TEXT NOT NULL,
        generated_at TEXT NOT NULL
      );`,
    ],
  },
  {
    version: 2,
    name: "session_concurrency_guards",
    statements: [
      `ALTER TABLE interview_sessions ADD COLUMN version INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE interview_sessions ADD COLUMN processing_client_message_id TEXT;`,
      `ALTER TABLE interview_sessions ADD COLUMN processing_claimed_at TEXT;`,
      `ALTER TABLE interview_sessions ADD COLUMN finishing_token TEXT;`,
      `ALTER TABLE interview_sessions ADD COLUMN finishing_started_at TEXT;`,
    ],
  },
  {
    version: 3,
    name: "session_candidate_materials",
    statements: [
      `ALTER TABLE interview_sessions ADD COLUMN materials_json TEXT NOT NULL DEFAULT '[]';`,
    ],
  },
  {
    version: 4,
    name: "session_pause_timing",
    statements: [
      `ALTER TABLE interview_sessions ADD COLUMN paused_at TEXT;`,
      `ALTER TABLE interview_sessions ADD COLUMN paused_duration_ms INTEGER NOT NULL DEFAULT 0;`,
    ],
  },
];

export const LATEST_SCHEMA_VERSION = Math.max(
  ...migrations.map((migration) => migration.version),
);
