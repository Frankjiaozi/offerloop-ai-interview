import type { DimensionKey } from "@/contracts/common";
import type { Dashboard } from "@/contracts/dashboard";
import type { AppDatabase } from "@/server/db/client";
import { listReports } from "@/server/repositories/report-repository";
import { listRoles } from "@/server/repositories/role-repository";
import {
  getSessionAggregates,
  listSessions,
} from "@/server/repositories/session-repository";
import { toPublicSession } from "@/server/interview/operations/mappers";

const labels: Record<DimensionKey, string> = {
  technical: "技术正确性",
  depth: "知识深度",
  logic: "逻辑严谨性",
  communication: "表达沟通",
  roleFit: "岗位匹配度",
};

export function getDashboard(db: AppDatabase): Dashboard {
  const reports = listReports(db);
  const sessions = listSessions(db, 20);
  const aggregates = getSessionAggregates(db);
  const hasHistory = reports.length > 0;
  const averageScore = hasHistory
    ? Math.round(
        reports.reduce((total, report) => total + report.overallScore, 0) /
          reports.length,
      )
    : 0;
  const totalPracticeMinutes = Math.round(aggregates.total_seconds / 60);

  const dimensionAverages = (
    Object.keys(labels) as DimensionKey[]
  ).map((key) => {
    const values = reports.map(
      (report) =>
        report.dimensions.find((dimension) => dimension.key === key)?.score ??
        0,
    );
    return {
      key,
      label: labels[key],
      score:
        values.length > 0
          ? Math.round(
              values.reduce((total, score) => total + score, 0) /
                values.length,
            )
          : 0,
    };
  });

  const scoreTrend = reports
    .slice(0, 8)
    .reverse()
    .map((report) => ({
      sessionId: report.sessionId,
      roleName: report.roleName,
      score: report.overallScore,
      completedAt: report.generatedAt,
    }));
  const dimensionTrend = reports
    .slice(0, 8)
    .reverse()
    .map((report) => ({
      sessionId: report.sessionId,
      completedAt: report.generatedAt,
      dimensions: report.dimensions.map((dimension) => ({
        key: dimension.key,
        score: dimension.score,
      })),
    }));

  return {
    completedSessions: aggregates.completed_count,
    totalPracticeMinutes,
    averageScore,
    hasHistory,
    scoreTrend,
    dimensionTrend,
    dimensionAverages,
    recentSessions: sessions.slice(0, 5).map((session) =>
      toPublicSession(session),
    ),
    recommendedRoles: listRoles(db).slice(0, 3),
  };
}
