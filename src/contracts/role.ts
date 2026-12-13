import { z } from "zod";
import {
  DifficultySchema,
  QuestionCategorySchema,
} from "./common";

export const RoleSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  shortName: z.string(),
  description: z.string(),
  icon: z.string(),
  accent: z.string(),
  competencies: z.array(z.string()),
  interviewFocus: z.array(z.string()),
  recommendedMinutes: z.number().int().positive(),
});
export type Role = z.infer<typeof RoleSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  category: QuestionCategorySchema,
  prompt: z.string(),
  intent: z.string(),
  difficulty: DifficultySchema,
  followUps: z.array(z.string()),
  referencePoints: z.array(z.string()),
});
export type Question = z.infer<typeof QuestionSchema>;
