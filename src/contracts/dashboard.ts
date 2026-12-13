import { z } from "zod";
import {
  DimensionKeySchema,
  IsoDateTimeSchema,
} from "./common";
import { InterviewSessionSchema } from "./interview";
import { RoleSchema } from "./role";

export const DashboardSchema = z.object({
  completedSessions: z.number().int().min(0),
  totalPracticeMinutes: z.number().int().min(0),
  averageScore: z.number().min(0).max(100),
  hasHistory: z.boolean(),
  scoreTrend: z.array(
    z.object({
      sessionId: z.string(),
      roleName: z.string(),
      score: z.number().min(0).max(100),
      completedAt: IsoDateTimeSchema,
    }),
  ),
  dimensionAverages: z.array(
    z.object({
      key: DimensionKeySchema,
      label: z.string(),
      score: z.number().min(0).max(100),
    }),
  ),
  recentSessions: z.array(InterviewSessionSchema),
  recommendedRoles: z.array(RoleSchema),
});
export type Dashboard = z.infer<typeof DashboardSchema>;
