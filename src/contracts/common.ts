import { z } from "zod";

export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

export const DifficultySchema = z.enum(["junior", "mid", "senior"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const InterviewModeSchema = z.enum(["practice", "stress"]);
export type InterviewMode = z.infer<typeof InterviewModeSchema>;

export const InputModeSchema = z.enum(["text", "voice"]);
export type InputMode = z.infer<typeof InputModeSchema>;

export const SessionStatusSchema = z.enum([
  "in_progress",
  "completed",
  "abandoned",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const QuestionCategorySchema = z.enum([
  "technical",
  "project",
  "scenario",
  "behavior",
]);
export type QuestionCategory = z.infer<typeof QuestionCategorySchema>;

export const DimensionKeySchema = z.enum([
  "technical",
  "depth",
  "logic",
  "communication",
  "roleFit",
]);
export type DimensionKey = z.infer<typeof DimensionKeySchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
