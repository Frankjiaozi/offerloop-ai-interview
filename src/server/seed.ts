import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { questions } from "./seed-data/questions";
import { roles } from "./seed-data/roles";
import type { AppDatabase } from "./db/client";
import { transaction } from "./db/helpers";

interface KnowledgeSection {
  id: string;
  title: string;
  content: string;
  source: string;
}

function splitKnowledge(roleSlug: string, markdown: string) {
  const source = `knowledge/${roleSlug}.md`;
  const sections: KnowledgeSection[] = [];
  const headingPattern = /^##\s+(.+)\r?\n([\s\S]*?)(?=^##\s+|(?![\s\S]))/gm;
  let match: RegExpExecArray | null = headingPattern.exec(markdown);
  while (match) {
    const title = match[1].trim();
    const content = match[2].trim();
    if (title && content) {
      sections.push({
        id: `${roleSlug}-${createHash("sha1")
          .update(`${roleSlug}:${title}`)
          .digest("hex")
          .slice(0, 12)}`,
        title,
        content,
        source,
      });
    }
    match = headingPattern.exec(markdown);
  }
  return sections;
}

export function seedDatabase(db: AppDatabase) {
  transaction(db, () => {
    const now = new Date().toISOString();
    const insertRole = db.prepare(`
      INSERT INTO roles (
        id, slug, name, short_name, description, icon, accent,
        competencies_json, interview_focus_json, recommended_minutes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug = excluded.slug,
        name = excluded.name,
        short_name = excluded.short_name,
        description = excluded.description,
        icon = excluded.icon,
        accent = excluded.accent,
        competencies_json = excluded.competencies_json,
        interview_focus_json = excluded.interview_focus_json,
        recommended_minutes = excluded.recommended_minutes
    `);
    for (const role of roles) {
      insertRole.run(
        role.id,
        role.slug,
        role.name,
        role.shortName,
        role.description,
        role.icon,
        role.accent,
        JSON.stringify(role.competencies),
        JSON.stringify(role.interviewFocus),
        role.recommendedMinutes,
        now,
      );
    }

    const insertQuestion = db.prepare(`
      INSERT INTO questions (
        id, role_id, category, prompt, intent, difficulty,
        follow_ups_json, reference_points_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        role_id = excluded.role_id,
        category = excluded.category,
        prompt = excluded.prompt,
        intent = excluded.intent,
        difficulty = excluded.difficulty,
        follow_ups_json = excluded.follow_ups_json,
        reference_points_json = excluded.reference_points_json
    `);
    for (const question of questions) {
      insertQuestion.run(
        question.id,
        question.roleId,
        question.category,
        question.prompt,
        question.intent,
        question.difficulty,
        JSON.stringify(question.followUps),
        JSON.stringify(question.referencePoints),
        now,
      );
    }

    const deleteKnowledge = db.prepare(
      "DELETE FROM knowledge_sources WHERE role_id = ?",
    );
    const insertKnowledge = db.prepare(`
      INSERT INTO knowledge_sources (id, role_id, title, source, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const role of roles) {
      const file = path.join(process.cwd(), "knowledge", `${role.slug}.md`);
      const markdown = readFileSync(file, "utf8");
      const sections = splitKnowledge(role.slug, markdown);
      deleteKnowledge.run(role.id);
      for (const section of sections) {
        insertKnowledge.run(
          section.id,
          role.id,
          section.title,
          section.source,
          section.content,
          now,
        );
      }
    }
  });
}

let seeded = false;

export function seedDatabaseOnce(db: AppDatabase) {
  if (!seeded) {
    seedDatabase(db);
    seeded = true;
  }
}
