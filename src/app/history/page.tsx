"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Filter,
  Mic2,
  PlayCircle,
  RefreshCw,
} from "lucide-react";
import type { InterviewSession } from "@/contracts/interview";
import { interviewApi } from "@/lib/api/interview";
import { cn, formatDuration } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type FilterValue = "all" | "in_progress" | "completed";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function HistoryPage() {
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [filter, setFilter] = useState<FilterValue>("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(() => {
    setLoading(true);
    setError(null);
    interviewApi
      .interviews(50)
      .then(setSessions)
      .catch((cause: unknown) => {
        if (cause instanceof TypeError) {
          setError("网络异常，请检查网络连接后重试。");
          return;
        }
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : "加载练习记录失败，请稍后重试",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const roleOptions = useMemo(() => {
    const roles = new Map<string, string>();
    for (const session of sessions) {
      if (!roles.has(session.roleSlug)) {
        roles.set(session.roleSlug, session.roleName);
      }
    }
    return Array.from(roles, ([value, label]) => ({ value, label }));
  }, [sessions]);

  const filtered = useMemo(
    () =>
      sessions.filter(
        (session) =>
          (filter === "all" || session.status === filter) &&
          (roleFilter === "all" || session.roleSlug === roleFilter),
      ),
    [filter, roleFilter, sessions],
  );

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="page-header">
          <div>
            <span className="page-eyebrow">
              <Clock3 size={12} />
              Practice archive
            </span>
            <h1 className="page-title">练习记录</h1>
            <p className="page-subtitle">
              每一场面试都会保留对话、得分和改进建议。未完成会话可以继续，不必一次练完。
            </p>
          </div>
          <Button asChild>
            <Link href="/interview/new">
              <Mic2 size={16} />
              新建面试
            </Link>
          </Button>
        </div>

        <div className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="segmented" role="group" aria-label="按状态筛选">
              {[
                { value: "all" as const, label: "全部" },
                { value: "in_progress" as const, label: "进行中" },
                { value: "completed" as const, label: "已完成" },
              ].map((item) => (
                <button
                  type="button"
                  key={item.value}
                  className={`segment ${filter === item.value ? "active" : ""}`}
                  onClick={() => setFilter(item.value)}
                  aria-pressed={filter === item.value}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Badge>
              <Filter size={12} />
              {filtered.length} 条记录
            </Badge>
          </div>
          {roleOptions.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="按岗位筛选"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                岗位
              </span>
              <button
                type="button"
                className={cn(
                  "chip cursor-pointer",
                  roleFilter === "all" && "accent",
                )}
                onClick={() => setRoleFilter("all")}
                aria-pressed={roleFilter === "all"}
              >
                全部岗位
              </button>
              {roleOptions.map((role) => (
                <button
                  type="button"
                  key={role.value}
                  className={cn(
                    "chip cursor-pointer",
                    roleFilter === role.value && "accent",
                  )}
                  onClick={() => setRoleFilter(role.value)}
                  aria-pressed={roleFilter === role.value}
                >
                  {role.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <section className="panel overflow-hidden">
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div className="list-card animate-pulse" key={index}>
                <div className="h-9 w-9 rounded-xl bg-black/5" />
                <div className="flex-1">
                  <div className="h-4 w-1/3 rounded bg-black/5" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-black/5" />
                </div>
              </div>
            ))
          ) : error ? (
            <div className="empty-state" role="alert">
              <div>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
                  <AlertCircle size={21} />
                </div>
                <h3>练习记录加载失败</h3>
                <p>{error}</p>
                <Button type="button" onClick={loadSessions} className="mt-5">
                  <RefreshCw size={16} />
                  重试
                </Button>
              </div>
            </div>
          ) : filtered.length ? (
            filtered.map((session) => (
              <Link
                href={
                  session.status === "completed"
                    ? `/report/${session.id}`
                    : `/interview/${session.id}`
                }
                className="list-card"
                key={session.id}
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  {session.status === "completed" ? (
                    <CheckCircle2 size={19} />
                  ) : (
                    <PlayCircle size={19} />
                  )}
                </div>
                <div className="list-card-main">
                  <h3>{session.title}</h3>
                  <p>
                    {session.roleName} · {formatDate(session.startedAt)} ·{" "}
                    {formatDuration(session.elapsedSeconds)}
                  </p>
                </div>
                <Badge tone={session.status === "completed" ? "accent" : "signal"}>
                  {session.status === "completed" ? "已完成" : "进行中"}
                </Badge>
                <span className="hidden w-14 text-right font-display text-xl font-bold text-[var(--accent)] sm:block">
                  {session.overallScore ?? "—"}
                </span>
                <ArrowRight size={16} className="text-[var(--muted)]" />
              </Link>
            ))
          ) : (
            <div className="empty-state">
              <div>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--signal-soft)] text-[var(--signal)]">
                  <CalendarDays size={21} />
                </div>
                <h3>这个筛选下还没有记录</h3>
                <p>换一个筛选条件，或者开始一场新的岗位模拟。</p>
                <Button asChild className="mt-5">
                  <Link href="/interview/new">开始第一场面试</Link>
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
