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
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";

type FilterValue = "all" | "in_progress" | "completed";

const statusFilters: readonly {
  value: FilterValue;
  label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "in_progress", label: "进行中" },
  { value: "completed", label: "已完成" },
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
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
    <div className="page-container rise-in workspace-page history-page">
      <header className="workspace-page-heading">
        <div>
          <span className="workspace-kicker">
            <Clock3 size={13} />
            PRACTICE ARCHIVE
          </span>
          <h1>练习记录</h1>
          <p>
            每一场面试都会保留对话、得分和改进建议。未完成会话可以继续，
            不必一次练完。
          </p>
        </div>
        <Button asChild className="workspace-primary-action">
          <Link href="/interview/new">
            <Mic2 size={16} />
            新建面试
          </Link>
        </Button>
      </header>

      <section className="history-filter-bar" aria-label="练习记录筛选">
        <div className="history-status-filter">
          <SegmentedControl
            ariaLabel="按状态筛选"
            options={statusFilters}
            value={filter}
            onChange={setFilter}
          />
        </div>

        {roleOptions.length > 0 && (
          <div
            className="history-role-filter"
            role="group"
            aria-label="按岗位筛选"
          >
            <span>岗位</span>
            <button
              type="button"
              className={cn(roleFilter === "all" && "selected")}
              onClick={() => setRoleFilter("all")}
              aria-pressed={roleFilter === "all"}
            >
              全部岗位
            </button>
            {roleOptions.map((role) => (
              <button
                type="button"
                key={role.value}
                className={cn(roleFilter === role.value && "selected")}
                onClick={() => setRoleFilter(role.value)}
                aria-pressed={roleFilter === role.value}
              >
                {role.label}
              </button>
            ))}
          </div>
        )}

        <span className="history-count">
          <Filter size={13} />
          {filtered.length} 条记录
        </span>
      </section>

      <section className="history-list-panel">
        {loading ? (
          Array.from({ length: 6 }).map((_, index) => (
            <div className="history-row history-row-skeleton" key={index}>
              <span />
              <div>
                <i />
                <i />
              </div>
            </div>
          ))
        ) : error ? (
          <EmptyState
            role="alert"
            tone="danger"
            icon={<AlertCircle size={21} />}
            title="练习记录加载失败"
            description={error}
            action={
              <Button type="button" onClick={loadSessions}>
                <RefreshCw size={16} />
                重试
              </Button>
            }
          />
        ) : filtered.length ? (
          filtered.map((session) => {
            const completed = session.status === "completed";
            return (
              <Link
                href={
                  completed
                    ? `/report/${session.id}`
                    : `/interview/${session.id}`
                }
                className="history-row"
                key={session.id}
              >
                <span
                  className={cn(
                    "history-row-icon",
                    completed && "completed",
                  )}
                  aria-hidden="true"
                >
                  {completed ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <PlayCircle size={18} />
                  )}
                </span>
                <span className="history-row-main">
                  <strong>{session.title}</strong>
                  <small>
                    {session.roleName} · {formatDate(session.startedAt)} ·{" "}
                    {formatDuration(session.elapsedSeconds)}
                  </small>
                </span>
                <span
                  className={cn(
                    "history-status",
                    completed && "completed",
                  )}
                >
                  {completed ? "已完成" : "进行中"}
                </span>
                <span
                  className={cn(
                    "history-score",
                    session.overallScore == null && "empty",
                  )}
                >
                  {session.overallScore ?? "—"}
                  {session.overallScore != null && <small>分</small>}
                </span>
                <ArrowRight
                  size={16}
                  className="history-row-arrow"
                  aria-hidden="true"
                />
              </Link>
            );
          })
        ) : (
          <EmptyState
            tone="warning"
            icon={<CalendarDays size={21} />}
            title="这个筛选下还没有记录"
            description="换一个筛选条件，或者开始一场新的岗位模拟。"
            action={
              <Button asChild>
                <Link href="/interview/new">开始第一场面试</Link>
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}
