"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  CalendarDays,
  Clock3,
  Mic2,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import type { Dashboard } from "@/contracts/dashboard";
import type { Role } from "@/contracts/role";
import { interviewApi } from "@/lib/api/interview";
import { formatDuration } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { RoleIcon } from "@/components/role-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function HomePage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);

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

  const recommended = roles.slice(0, 3);

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="hero-grid">
          <section className="hero-panel">
            <span className="corner-note">01</span>
            <div className="hero-copy">
              <div className="page-eyebrow">
                <Sparkles size={12} />
                AI Interview Coach
              </div>
              <h1>把每一次练习，变成面试底气。</h1>
              <p>
                基于目标岗位的本地知识库，模拟真实技术面试节奏。回答后立即追问，
                结束后获得技术、深度、逻辑、表达和岗位匹配五维复盘。
              </p>
              <div className="hero-actions">
                <Button asChild>
                  <Link href="/interview/new">
                    <Mic2 size={17} />
                    开始模拟面试
                  </Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/knowledge">
                    <BookOpenText size={17} />
                    浏览岗位知识库
                  </Link>
                </Button>
              </div>
            </div>
          </section>

          <div className="metric-stack">
            <article className="panel metric-card">
              <div className="flex items-center justify-between">
                <div className="metric-label">累计练习</div>
                <Clock3 size={17} className="text-[var(--accent)]" />
              </div>
              <div className="metric-value">
                {dashboard?.totalPracticeMinutes ?? 0}
                <span className="ml-1 font-sans text-sm font-semibold text-[var(--muted)]">
                  分钟
                </span>
              </div>
              <div className="mt-4 chip-row">
                <Badge tone="accent">
                  {dashboard?.completedSessions ?? 0} 次完成
                </Badge>
              </div>
            </article>

            <article className="panel metric-card">
              <div className="flex items-center justify-between">
                <div className="metric-label">平均表现</div>
                <TrendingUp size={17} className="text-[var(--signal)]" />
              </div>
              <div className="metric-value">
                {dashboard?.hasHistory ? dashboard.averageScore : "—"}
                {dashboard?.hasHistory && (
                  <span className="ml-1 font-sans text-sm font-semibold text-[var(--muted)]">
                    / 100
                  </span>
                )}
              </div>
              <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">
                {dashboard?.hasHistory
                  ? "持续练习后，系统会逐步稳定你的能力画像。"
                  : "完成第一场面试后，这里会出现你的能力基线。"}
              </p>
            </article>
          </div>
        </div>

        <div className="section-heading">
          <div>
            <h2>选一个最近想拿下的岗位</h2>
            <p>每类岗位使用独立题库、追问策略和岗位知识上下文。</p>
          </div>
          <Button asChild variant="ghost">
            <Link href="/interview/new">
              全部岗位 <ArrowRight size={15} />
            </Link>
          </Button>
        </div>

        <section className="role-grid">
          {loading
            ? Array.from({ length: 3 }).map((_, index) => (
                <div
                  className="role-card animate-pulse"
                  key={`skeleton-${index}`}
                >
                  <div className="h-10 w-10 rounded-xl bg-black/5" />
                  <div className="mt-5 h-5 w-2/3 rounded bg-black/5" />
                  <div className="mt-4 h-20 rounded bg-black/5" />
                </div>
              ))
            : recommended.map((role) => (
                <Link
                  href={`/interview/new?role=${role.slug}`}
                  key={role.id}
                  className="role-card"
                >
                  <div className="role-icon">
                    <RoleIcon name={role.icon} />
                  </div>
                  <h3>{role.name}</h3>
                  <p>{role.description}</p>
                  <div className="role-meta">
                    <span>{role.recommendedMinutes} 分钟</span>
                    <span>查看重点 →</span>
                  </div>
                </Link>
              ))}
        </section>

        <div className="section-heading">
          <div>
            <h2>你的能力趋势</h2>
            <p>用多次练习观察变化，不用一次发挥给自己下结论。</p>
          </div>
          <Badge>
            <Target size={12} />
            目标：75+
          </Badge>
        </div>

        <div className="two-col">
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">综合得分走势</h3>
              <span className="text-[11px] text-[var(--muted)]">
                最近 {dashboard?.scoreTrend.length ?? 0} 次
              </span>
            </div>
            <div className="h-[220px] w-full">
              {dashboard?.scoreTrend.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboard.scoreTrend}>
                    <CartesianGrid
                      vertical={false}
                      stroke="rgba(23,33,27,0.08)"
                    />
                    <XAxis
                      dataKey="completedAt"
                      tickFormatter={(value: string) => formatDate(value)}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#5f6b63" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                      tick={{ fontSize: 11, fill: "#5f6b63" }}
                    />
                    <Tooltip
                      formatter={(value) => [`${value} 分`, "综合得分"]}
                      labelFormatter={(value) => formatDate(String(value))}
                      contentStyle={{
                        border: "1px solid #ddd",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#146b4f"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#146b4f", strokeWidth: 0 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state min-h-[220px]">
                  <div>
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <TrendingUp size={21} />
                    </div>
                    <h3>趋势还在等待第一笔数据</h3>
                    <p>完成一次面试后，这里会记录你的综合得分。</p>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">五维能力画像</h3>
              <span className="text-[11px] text-[var(--muted)]">历史平均</span>
            </div>
            <div className="mt-5">
              {(dashboard?.dimensionAverages ?? []).map((dimension) => (
                <div className="dimension-row" key={dimension.key}>
                  <span>{dimension.label}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${dimension.score}%` }}
                    />
                  </div>
                  <strong>
                    {dashboard?.hasHistory ? dimension.score : "—"}
                  </strong>
                </div>
              ))}
              {!dashboard?.dimensionAverages.length && (
                <div className="empty-state min-h-[220px]">
                  <p>完成报告后会显示五维能力分布。</p>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="section-heading">
          <div>
            <h2>最近练习</h2>
            <p>未完成的会话可以继续；已完成会话可回看能力报告。</p>
          </div>
          <Button asChild variant="ghost">
            <Link href="/history">
              查看全部 <ArrowRight size={15} />
            </Link>
          </Button>
        </div>

        <section className="panel overflow-hidden">
          {dashboard?.recentSessions.length ? (
            dashboard.recentSessions.map((session) => (
              <Link
                href={
                  session.status === "completed"
                    ? `/report/${session.id}`
                    : `/interview/${session.id}`
                }
                key={session.id}
                className="list-card"
              >
                <span
                  className={`status-dot ${
                    session.status === "completed" ? "done" : ""
                  }`}
                />
                <div className="list-card-main">
                  <h3>{session.title}</h3>
                  <p>
                    {session.status === "completed" ? "已完成" : "进行中"} ·{" "}
                    {formatDate(session.startedAt)} ·{" "}
                    {formatDuration(session.elapsedSeconds)}
                  </p>
                </div>
                <span className="list-score">
                  {session.overallScore ?? "→"}
                </span>
              </Link>
            ))
          ) : (
            <div className="empty-state">
              <div>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--signal-soft)] text-[var(--signal)]">
                  <CalendarDays size={21} />
                </div>
                <h3>还没有练习记录</h3>
                <p>从一次 20 分钟的岗位模拟开始，先建立你的能力基线。</p>
                <Button asChild className="mt-5">
                  <Link href="/interview/new">创建第一场面试</Link>
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
