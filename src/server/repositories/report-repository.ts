import {
  InterviewReportSchema,
  type InterviewReport,
} from "@/contracts";
import type { AppDatabase } from "@/server/db/client";

interface ReportRow {
  id: string;
  session_id: string;
  report_json: string;
  generated_at: string;
}

function parseReportJson(value: string) {
  const raw = JSON.parse(value) as Record<string, unknown>;
  if (raw.completion) {
    return InterviewReportSchema.parse(raw);
  }
  const questionReviews = Array.isArray(raw.questionReviews)
    ? raw.questionReviews
    : [];
  return InterviewReportSchema.parse({
    ...raw,
    completion: {
      reason: "manual",
      answeredQuestions: questionReviews.length,
      totalQuestions: Math.max(questionReviews.length, 1),
    },
  });
}

export function findReportBySessionId(db: AppDatabase, sessionId: string) {
  const row = db
    .prepare("SELECT * FROM interview_reports WHERE session_id = ?")
    .get(sessionId) as ReportRow | undefined;
  if (!row) {
    return null;
  }
  return parseReportJson(row.report_json);
}

export function insertReport(db: AppDatabase, report: InterviewReport) {
  db.prepare(`
    INSERT INTO interview_reports (id, session_id, report_json, generated_at)
    VALUES (?, ?, ?, ?)
  `).run(
    report.id,
    report.sessionId,
    JSON.stringify(report),
    report.generatedAt,
  );
}

export function listReports(db: AppDatabase) {
  const rows = db
    .prepare(
      "SELECT * FROM interview_reports ORDER BY generated_at DESC",
    )
    .all() as unknown as ReportRow[];
  return rows.map((row) => parseReportJson(row.report_json));
}
