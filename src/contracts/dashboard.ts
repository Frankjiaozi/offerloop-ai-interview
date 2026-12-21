import { z } from "zod";
import {
  DimensionKeySchema,
  IsoDateTimeSchema,
} from "./common";
import { InterviewSessionSchema } from "./interview";
import { RoleSchema } from "./role";

const DimensionTrendScoresSchema = z
  .array(
    z.object({
      key: DimensionKeySchema,
      score: z.number().min(0).max(100),
    }),
  )
  .length(5)
  .superRefine((dimensions, context) => {
    const keys = dimensions.map((dimension) => dimension.key);
    if (new Set(keys).size !== keys.length) {
      context.addIssue({
        code: "custom",
        message: "维度趋势不能包含重复维度",
      });
    }
    if (!DimensionKeySchema.options.every((key) => keys.includes(key))) {
      context.addIssue({
        code: "custom",
        message: "维度趋势必须包含完整的五个能力维度",
      });
    }
  });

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
  /**
   * 最近最多 8 场已完成面试的五维分数，用于维度趋势图。每场必须恰好包含
   * 五个互不重复且完整的 DimensionKey。旧服务可省略。
   */
  dimensionTrend: z
    .array(
      z.object({
        sessionId: z.string(),
        completedAt: IsoDateTimeSchema,
        dimensions: DimensionTrendScoresSchema,
      }),
    )
    .max(8)
    .optional(),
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
