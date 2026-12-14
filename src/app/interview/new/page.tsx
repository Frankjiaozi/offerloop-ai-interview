"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  FileText,
  Gauge,
  Layers3,
  Mic2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { Difficulty, InterviewMode } from "@/contracts/common";
import type { Role } from "@/contracts/role";
import { interviewApi } from "@/lib/api/interview";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { RoleIcon } from "@/components/role-icon";
import { MaterialInputSection } from "@/components/interview/material-input-section";
import { useMaterialDrafts } from "@/components/interview/use-material-drafts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const difficulties: { value: Difficulty; label: string; hint: string }[] = [
  { value: "junior", label: "基础", hint: "概念与常见场景" },
  { value: "mid", label: "进阶", hint: "原理、项目与取舍" },
  { value: "senior", label: "挑战", hint: "系统设计与故障排查" },
];

const modes: { value: InterviewMode; label: string; hint: string }[] = [
  { value: "practice", label: "练习模式", hint: "温和反馈，适合首次练习" },
  { value: "stress", label: "压力模式", hint: "更强追问，模拟正式面试" },
];

function SetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [roles, setRoles] = useState<Role[]>([]);
  const [roleSlug, setRoleSlug] = useState(
    searchParams.get("role") ?? "java-backend",
  );
  const [difficulty, setDifficulty] = useState<Difficulty>("mid");
  const [mode, setMode] = useState<InterviewMode>("practice");
  const [questionCount, setQuestionCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const materialDrafts = useMaterialDrafts();

  useEffect(() => {
    interviewApi
      .roles()
      .then((data) => {
        setRoles(data);
        setRoleSlug((current) =>
          data.some((role) => role.slug === current)
            ? current
            : (data[0]?.slug ?? current),
        );
      })
      .catch((error: Error) => toast.error(error.message));
  }, []);

  const selectedRole = useMemo(
    () => roles.find((role) => role.slug === roleSlug),
    [roles, roleSlug],
  );

  function toggleFocus(focus: string) {
    setFocusAreas((current) =>
      current.includes(focus)
        ? current.filter((item) => item !== focus)
        : current.length >= 3
          ? current
          : [...current, focus],
    );
  }

  async function startInterview() {
    if (!selectedRole) return;
    if (materialDrafts.validationMessage) {
      toast.error(materialDrafts.validationMessage);
      return;
    }
    setLoading(true);
    try {
      const session = await interviewApi.createInterview({
        roleSlug,
        difficulty,
        mode,
        questionCount,
        durationMinutes,
        focusAreas,
        materials: materialDrafts.materials,
      });
      router.push(`/interview/${session.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建面试失败");
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="page-header">
          <div>
            <Button asChild variant="ghost" className="-ml-3 mb-3">
              <button type="button" onClick={() => router.back()}>
                <ArrowLeft size={15} />
                返回
              </button>
            </Button>
            <span className="page-eyebrow">
              <Sparkles size={12} />
              Interview setup
            </span>
            <h1 className="page-title">配置这次练习</h1>
            <p className="page-subtitle">
              岗位决定题库和知识库，练习强度决定追问力度。建议一次只聚焦一到两个
              能力点，复盘会更具体。
            </p>
          </div>
          <Badge tone="accent">
            <Gauge size={12} />
            可离线演示
          </Badge>
        </div>

        <section>
          <div className="form-label" id="role-group-label">
            目标岗位
          </div>
          <div className="role-grid">
            {roles.map((role) => (
              <button
                type="button"
                key={role.id}
                className={cn(
                  "role-card text-left",
                  role.slug === roleSlug && "selected",
                )}
                aria-pressed={role.slug === roleSlug}
                onClick={() => {
                  setRoleSlug(role.slug);
                  setFocusAreas([]);
                  setDurationMinutes(role.recommendedMinutes);
                }}
              >
                <div className="flex items-start justify-between">
                  <div className="role-icon">
                    <RoleIcon name={role.icon} />
                  </div>
                  {role.slug === roleSlug && (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)] text-white">
                      <Check size={15} />
                    </span>
                  )}
                </div>
                <h3>{role.name}</h3>
                <p>{role.description}</p>
                <div className="role-meta">
                  <span>{role.recommendedMinutes} 分钟</span>
                  <span>{role.competencies.length} 个能力项</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        <div className="two-col mt-5">
          <section className="panel form-section">
            <div className="form-label">难度</div>
            <div className="grid gap-2">
              {difficulties.map((item) => (
                <button
                  type="button"
                  key={item.value}
                  onClick={() => setDifficulty(item.value)}
                  aria-pressed={difficulty === item.value}
                  className={cn(
                    "flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
                    difficulty === item.value
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-white/50",
                  )}
                >
                  <span>
                    <span className="block text-sm font-bold">{item.label}</span>
                    <span className="mt-1 block text-[11px] text-[var(--muted)]">
                      {item.hint}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "h-4 w-4 rounded-full border",
                      difficulty === item.value
                        ? "border-[var(--accent)] bg-[var(--accent)] shadow-[inset_0_0_0_4px_var(--accent-soft)]"
                        : "border-[var(--line-strong)]",
                    )}
                  />
                </button>
              ))}
            </div>
          </section>

          <section className="panel form-section">
            <div className="form-label">面试风格</div>
            <div className="grid gap-2">
              {modes.map((item) => (
                <button
                  type="button"
                  key={item.value}
                  onClick={() => setMode(item.value)}
                  aria-pressed={mode === item.value}
                  className={cn(
                    "flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
                    mode === item.value
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-white/50",
                  )}
                >
                  <span>
                    <span className="block text-sm font-bold">{item.label}</span>
                    <span className="mt-1 block text-[11px] text-[var(--muted)]">
                      {item.hint}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "h-4 w-4 rounded-full border",
                      mode === item.value
                        ? "border-[var(--accent)] bg-[var(--accent)] shadow-[inset_0_0_0_4px_var(--accent-soft)]"
                        : "border-[var(--line-strong)]",
                    )}
                  />
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="two-col mt-5">
          <section className="panel form-section">
            <div className="flex items-center justify-between">
              <label className="form-label mb-0" htmlFor="question-count">
                题目数量
              </label>
              <span className="font-display text-2xl font-bold text-[var(--accent)]">
                {questionCount}
              </span>
            </div>
            <input
              className="range-input mt-6"
              id="question-count"
              type="range"
              min={3}
              max={8}
              step={1}
              value={questionCount}
              onChange={(event) => setQuestionCount(Number(event.target.value))}
            />
            <div className="mt-2 flex justify-between text-[10px] text-[var(--muted)]">
              <span>3 题 · 快速热身</span>
              <span>8 题 · 深度练习</span>
            </div>
          </section>

          <section className="panel form-section">
            <div className="flex items-center justify-between">
              <label className="form-label mb-0" htmlFor="duration-minutes">
                预计时长
              </label>
              <span className="font-display text-2xl font-bold text-[var(--accent)]">
                {durationMinutes} 分钟
              </span>
            </div>
            <input
              className="range-input mt-6"
              id="duration-minutes"
              type="range"
              min={10}
              max={45}
              step={5}
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(Number(event.target.value))}
            />
            <div className="mt-2 flex justify-between text-[10px] text-[var(--muted)]">
              <span>10 分钟</span>
              <span>45 分钟</span>
            </div>
          </section>
        </div>

        <section className="panel form-section">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="form-label mb-1">本次关注点</div>
              <p className="m-0 text-[11px] text-[var(--muted)]">
                最多选 3 个，系统会优先匹配相关题目。
              </p>
            </div>
            <Badge>{focusAreas.length}/3</Badge>
          </div>
          <div className="chip-row mt-5">
            {(selectedRole?.interviewFocus ?? []).map((focus) => (
              <button
                type="button"
                key={focus}
                onClick={() => toggleFocus(focus)}
                aria-pressed={focusAreas.includes(focus)}
                className={cn(
                  "chip cursor-pointer",
                  focusAreas.includes(focus) && "accent",
                )}
              >
                {focusAreas.includes(focus) && <Check size={12} />}
                {focus}
              </button>
            ))}
          </div>
        </section>

        <MaterialInputSection
          controller={materialDrafts}
          disabled={loading}
        />

        <section className="panel-strong mt-5 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-3">
              <Badge tone="accent">
                <Layers3 size={12} />
                {selectedRole?.name ?? "岗位加载中"}
              </Badge>
              <Badge>
                <Clock3 size={12} />
                {questionCount} 题 · {durationMinutes} 分钟
              </Badge>
              <Badge>
                <Mic2 size={12} />
                支持语音与文字
              </Badge>
              {materialDrafts.filledCount > 0 && (
                <Badge tone="signal">
                  <FileText size={12} />
                  {materialDrafts.filledCount} 项材料
                </Badge>
              )}
            </div>
            <Button
              onClick={startInterview}
              disabled={loading || !selectedRole}
              className="min-w-40"
            >
              {loading ? <span className="spinner" /> : <Mic2 size={17} />}
              {loading ? "正在准备面试" : "进入面试间"}
              {!loading && <ArrowRight size={16} />}
            </Button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function NewInterviewPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="page-container py-20">
            <div className="panel empty-state">
              <p>正在读取岗位配置……</p>
            </div>
          </div>
        </AppShell>
      }
    >
      <SetupContent />
    </Suspense>
  );
}
