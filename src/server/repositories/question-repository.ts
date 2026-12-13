import type { Difficulty } from "@/contracts/common";
import { QuestionSchema, type Question } from "@/contracts/role";
import type { AppDatabase } from "@/server/db/client";
import { parseJson } from "@/server/db/helpers";
import { z } from "zod";

interface QuestionRow {
  id: string;
  role_id: string;
  category: Question["category"];
  prompt: string;
  intent: string;
  difficulty: Difficulty;
  follow_ups_json: string;
  reference_points_json: string;
}

function mapQuestion(row: QuestionRow): Question {
  return QuestionSchema.parse({
    id: row.id,
    roleId: row.role_id,
    category: row.category,
    prompt: row.prompt,
    intent: row.intent,
    difficulty: row.difficulty,
    followUps: parseJson(row.follow_ups_json, z.array(z.string())),
    referencePoints: parseJson(
      row.reference_points_json,
      z.array(z.string()),
    ),
  });
}

export function listQuestionsForRole(db: AppDatabase, roleId: string) {
  const rows = db
    .prepare("SELECT * FROM questions WHERE role_id = ? ORDER BY rowid ASC")
    .all(roleId) as unknown as QuestionRow[];
  return rows.map(mapQuestion);
}
