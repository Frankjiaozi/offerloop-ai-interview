"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { Route } from "next";
import { Bell, Clock3, Flame, ListChecks, Star } from "lucide-react";
import { toast } from "sonner";
import type { DimensionKey } from "@/contracts/common";
import type { Dashboard } from "@/contracts/dashboard";
import type { Role } from "@/contracts/role";
import { interviewApi } from "@/lib/api/interview";
import styles from "./home.module.css";

// 地形是纯 WebGL 组件，只在浏览器里渲染；它铺在首页最底层，不占布局
const AbilityTerrain = dynamic(
  () => import("@/components/terrain/ability-terrain"),
  {
    ssr: false,
    loading: () => null,
  },
);

const dimensionSeries: Array<{
  key: DimensionKey;
  label: string;
  color: string;
}> = [
  { key: "technical", label: "技术正确性", color: "#6b665f" },
  { key: "depth", label: "知识深度", color: "#9b958e" },
  { key: "logic", label: "逻辑严谨性", color: "#b8b2ab" },
  { key: "communication", label: "表达沟通", color: "#cbc6c0" },
  { key: "roleFit", label: "岗位匹配度", color: "#ddd9d4" },
];

function formatShortDate(value: string) {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${month}-${day}`;
}

function formatScore(value: number | null | undefined) {
  if (value == null) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function buildSmoothPath(points: Array<{ x: number; y: number }>) {
  if (points.length < 2) return "";
  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[Math.max(0, index - 1)];
    const current = points[index];
    const next = points[index + 1];
    const afterNext = points[Math.min(points.length - 1, index + 2)];
    const controlOne = {
      x: current.x + (next.x - previous.x) / 8,
      y: current.y + (next.y - previous.y) / 8,
    };
    const controlTwo = {
      x: next.x - (afterNext.x - current.x) / 8,
      y: next.y - (afterNext.y - current.y) / 8,
    };
    path += ` C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${next.x} ${next.y}`;
  }

  return path;
}

export default function HomePage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [chartView, setChartView] = useState<"terrain" | "trend">("terrain");
  // 地形铺在首页底层，这块区域只负责占位和放标题、切换按钮
  const terrainZoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.allSettled([interviewApi.dashboard(), interviewApi.roles()])
      .then(([dashboardResult, roleResult]) => {
        let loadedDashboard: Dashboard | null = null;

        if (dashboardResult.status === "fulfilled") {
          loadedDashboard = dashboardResult.value;
          setDashboard(loadedDashboard);
        } else {
          toast.error(
            dashboardResult.reason instanceof Error
              ? dashboardResult.reason.message
              : "训练数据加载失败",
          );
        }

        if (roleResult.status === "fulfilled") {
          setRoles(roleResult.value);
        } else {
          if (loadedDashboard?.recommendedRoles.length) {
            setRoles(loadedDashboard.recommendedRoles);
          }
          toast.error(
            roleResult.reason instanceof Error
              ? roleResult.reason.message
              : "岗位列表加载失败",
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const recentSessions = dashboard?.recentSessions ?? [];
  const primaryRole = roles[0] ?? dashboard?.recommendedRoles[0] ?? null;
  const startHref: Route = primaryRole
    ? (`/interview/new?role=${primaryRole.slug}` as Route)
    : "/interview/new";

  const recentPracticeQuestions = useMemo(
    () =>
      recentSessions.reduce((total, session) => {
        if (session.status === "completed") {
          return total + session.questionCount;
        }
        return total + Math.max(0, session.currentQuestionIndex);
      }, 0),
    [recentSessions],
  );

  // 趋势折线：全部面试记录，按完成时间排列
  const trendData = useMemo(() => {
    const source = dashboard?.dimensionTrend ?? [];

    return source.map((point) => {
      const row: Record<string, string | number> = {
        date: formatShortDate(point.completedAt),
      };
      point.dimensions.forEach((dimension) => {
        row[dimension.key] = dimension.score;
      });
      return row;
    });
  }, [dashboard?.dimensionTrend]);

  // 地形图：全部面试记录里各维度的平均分。
  // 接口没有给出逐场趋势时，退回用全量的维度均分。
  const terrain = useMemo(() => {
    const hasTrend = (dashboard?.dimensionTrend?.length ?? 0) > 0;
    const useAverages =
      !hasTrend && (dashboard?.dimensionAverages?.length ?? 0) > 0;

    const dimensions = dimensionSeries.map((series) => {
      if (useAverages) {
        const found = dashboard?.dimensionAverages.find(
          (item) => item.key === series.key,
        );
        return { key: series.key, label: series.label, score: found?.score ?? 0 };
      }

      const values = trendData
        .map((row) => Number(row[series.key]))
        .filter((value) => Number.isFinite(value));
      const score = values.length
        ? values.reduce((total, value) => total + value, 0) / values.length
        : 0;
      return { key: series.key, label: series.label, score };
    });

    const sessionCount = useAverages
      ? (dashboard?.completedSessions ?? 0)
      : trendData.length;
    const average =
      sessionCount === 0
        ? null
        : dimensions.reduce((sum, item) => sum + item.score, 0) /
          dimensions.length;

    return { dimensions, sessionCount, average };
  }, [
    trendData,
    dashboard?.dimensionTrend,
    dashboard?.dimensionAverages,
    dashboard?.completedSessions,
  ]);

  const statCards = [
    {
      value: loading ? "···" : (dashboard?.completedSessions ?? 0),
      label: "累计面试次数",
      title: "已完成并生成报告的面试总数",
      icon: Clock3,
    },
    {
      value: loading
        ? "···"
        : dashboard?.hasHistory
          ? formatScore(dashboard.averageScore)
          : "—",
      label: "平均得分",
      title: "已完成面试报告的平均总分",
      icon: Star,
    },
    {
      value: loading ? "···" : recentPracticeQuestions,
      label: "近期练习题数",
      title: "按首页载入的最近 5 场面试统计",
      icon: ListChecks,
    },
    {
      value: loading ? "···" : (dashboard?.totalPracticeMinutes ?? 0),
      label: "累计练习分钟",
      title: "所有已记录面试的累计练习时长",
      icon: Flame,
    },
  ];

  return (
    <div className={`${styles.home} rise-in`} aria-busy={loading}>
      {chartView === "terrain" ? (
        <AbilityTerrain
          dimensions={terrain.dimensions}
          averageScore={terrain.average}
          sessionCount={terrain.sessionCount}
          emptyHint={
            loading || terrain.sessionCount > 0 ? null : "还没有面试记录"
          }
          zoneRef={terrainZoneRef}
        />
      ) : null}

      <div className={styles.main}>
        <Link href="/history" className={styles.notification} aria-label="查看练习动态">
          <Bell size={21} strokeWidth={1.65} />
        </Link>

        <header className={styles.heading}>
          <h1>
            <span className={styles.titleMuted}>准备好迎接</span>
            <span className={styles.titlePhrase}>下一场面试了吗？</span>
          </h1>
          <p>通过 AI 模拟训练，让每一次表达都更加从容。</p>
        </header>

        <section className={styles.stats} aria-label="训练概况">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                className={styles.statCard}
                key={card.label}
                title={card.title}
              >
                <div>
                  <strong>{card.value}</strong>
                  <span>{card.label}</span>
                </div>
                <i className={styles.statIcon} aria-hidden="true">
                  <Icon size={18} strokeWidth={1.65} />
                </i>
              </article>
            );
          })}
        </section>

        <section className={styles.hero}>
          <Image
            src="/hero-sphere.webp"
            alt=""
            fill
            priority
            sizes="(max-width: 920px) 100vw, 652px"
            className={styles.heroImage}
          />
          <div className={styles.heroCopy}>
            <h2>开始模拟面试</h2>
            <p>根据目标岗位生成个性化面试场景，体验真实 AI 面试。</p>
            <Link href={startHref} className={styles.startButton}>
              立即开始
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        <section
          className={styles.terrainZone}
          ref={terrainZoneRef}
          aria-labelledby="terrain-title"
        >
          <div className={styles.zoneHead}>
            <h2 id="terrain-title">
              {chartView === "terrain" ? "能力地形" : "能力成长趋势"}
            </h2>
            <div className={styles.sectionControls}>
              <div className={styles.viewTabs} role="group" aria-label="图表视图">
                <button
                  type="button"
                  className={
                    chartView === "terrain"
                      ? styles.rangeActive
                      : styles.rangeButton
                  }
                  onClick={() => setChartView("terrain")}
                  aria-pressed={chartView === "terrain"}
                >
                  地形
                </button>
                <button
                  type="button"
                  className={
                    chartView === "trend"
                      ? styles.rangeActive
                      : styles.rangeButton
                  }
                  onClick={() => setChartView("trend")}
                  aria-pressed={chartView === "trend"}
                >
                  趋势
                </button>
              </div>
            </div>
          </div>

          {chartView === "trend" ? (
            <div className={styles.trendPanel}>
              <div className={styles.trendBody}>
                <div className={styles.chartWrap}>
                  {trendData.length > 0 ? (
                    <div
                      className={styles.simpleChart}
                      aria-label="五维能力成长折线图"
                      role="img"
                    >
                      <div className={styles.yAxis} aria-hidden="true">
                        <span>100</span>
                        <span>75</span>
                        <span>50</span>
                        <span>25</span>
                      </div>
                      <svg
                        viewBox="0 0 360 140"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        {[100, 75, 50, 25].map((tick) => {
                          const y = 8 + ((100 - tick) / 100) * 124;
                          return (
                            <line
                              key={tick}
                              x1="0"
                              x2="360"
                              y1={y}
                              y2={y}
                              stroke="#e9e6e1"
                              strokeDasharray="4 5"
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                        {dimensionSeries.map((series) => {
                          const points = trendData.flatMap((row, index) => {
                            const value = Number(row[series.key]);
                            if (!Number.isFinite(value)) return [];
                            const x =
                              trendData.length === 1
                                ? 180
                                : 4 + (index / (trendData.length - 1)) * 352;
                            const y = 132 - (Math.max(0, Math.min(100, value)) / 100) * 124;
                            return [{ x, y }];
                          });

                          if (points.length === 0) return null;
                          if (points.length === 1) {
                            const point = points[0];
                            return (
                              <circle
                                key={series.key}
                                cx={point.x}
                                cy={point.y}
                                r="3"
                                fill={series.color}
                              />
                            );
                          }

                          return (
                            <path
                              key={series.key}
                              d={buildSmoothPath(points)}
                              fill="none"
                              stroke={series.color}
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                      </svg>
                    </div>
                  ) : (
                    <div className={styles.emptyChart}>
                      <span>暂无成长数据</span>
                    </div>
                  )}
                </div>

                <div className={styles.legend} aria-label="能力维度图例">
                  {dimensionSeries.map((series) => (
                    <span key={series.key}>
                      <i style={{ background: series.color }} />
                      {series.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
