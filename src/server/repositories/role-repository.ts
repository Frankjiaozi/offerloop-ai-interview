import { RoleSchema, type Role } from "@/contracts/role";
import type { AppDatabase } from "@/server/db/client";
import { parseJson } from "@/server/db/helpers";
import { z } from "zod";

interface RoleRow {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  description: string;
  icon: string;
  accent: string;
  competencies_json: string;
  interview_focus_json: string;
  recommended_minutes: number;
}

function mapRole(row: RoleRow): Role {
  return RoleSchema.parse({
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    description: row.description,
    icon: row.icon,
    accent: row.accent,
    competencies: parseJson(row.competencies_json, z.array(z.string())),
    interviewFocus: parseJson(row.interview_focus_json, z.array(z.string())),
    recommendedMinutes: row.recommended_minutes,
  });
}

export function listRoles(db: AppDatabase) {
  const rows = db
    .prepare("SELECT * FROM roles ORDER BY rowid ASC")
    .all() as unknown as RoleRow[];
  return rows.map(mapRole);
}

export function findRoleBySlug(db: AppDatabase, slug: string) {
  const row = db
    .prepare("SELECT * FROM roles WHERE slug = ?")
    .get(slug) as RoleRow | undefined;
  return row ? mapRole(row) : null;
}

export function findRoleById(db: AppDatabase, id: string) {
  const row = db
    .prepare("SELECT * FROM roles WHERE id = ?")
    .get(id) as RoleRow | undefined;
  return row ? mapRole(row) : null;
}
