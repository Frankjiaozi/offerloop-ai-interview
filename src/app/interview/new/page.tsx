"use client";

import Image from "next/image";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clock3,
  Footprints,
  Layers3,
  MessageCircle,
  Target,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type { Difficulty, InterviewMode } from "@/contracts/common";
import type { Role } from "@/contracts/role";
import { RoleIcon } from "@/components/role-icon";
import { MaterialInputSection } from "@/components/interview/material-input-section";
import { useMaterialDrafts } from "@/components/interview/use-material-drafts";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { interviewApi } from "@/lib/api/interview";
import { cn } from "@/lib/utils";

const difficulties: {
  value: Difficulty;
  label: string;
  hint: string;
  icon: typeof Footprints;
}[] = [
  {
    value: "junior",
    label: "轻松练习",
    hint: "基础题为主，节奏平缓",
    icon: Footprints,
  },
  {
    value: "mid",
    label: "标准面试",
    hint: "贴近真实面试，推荐大多数人",
    icon: Target,
  },
  {
    value: "senior",
    label: "高强度挑战",
    hint: "难度更高，追问更深入",
    icon: Zap,
  },
];

const modes: {
  value: InterviewMode;
  label: string;
  hint: string;
  icon: typeof MessageCircle;
}[] = [
  {
    value: "practice",
    label: "自由模拟",
    hint: "轻松练习，逐步建立表达节奏",
    icon: MessageCircle,
  },
  {
    value: "stress",
    label: "压力面试",
    hint: "连续追问，模拟正式面试节奏",
    icon: Zap,
  },
];

function difficultyLabel(value: Difficulty) {
  return difficulties.find((item) => item.value === value)?.label ?? value;
}

function CircularNumberControl({
  id,
  value,
  min,
  max,
  step,
  label,
  unit,
  icon,
  onChange,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  unit: string;
  icon: ReactNode;
  onChange: (value: number) => void;
}) {
  const controlRef = useRef<HTMLDivElement | null>(null);
  const radius = 49;
  const circumference = 2 * Math.PI * radius;
  const ratio = (value - min) / (max - min);
  const dashOffset = circumference * (1 - ratio);

  function updateFromPointer(clientX: number, clientY: number) {
    const node = controlRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radians = Math.atan2(clientY - centerY, clientX - centerX);
    let degrees = (radians * 180) / Math.PI + 90;
    if (degrees < 0) degrees += 360;
    const rawValue = min + (degrees / 360) * (max - min);
    const steppedValue =
      min + Math.round((rawValue - min) / step) * step;
    onChange(Math.min(max, Math.max(min, steppedValue)));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromPointer(event.clientX, event.clientY);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      updateFromPointer(event.clientX, event.clientY);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      onChange(Math.min(max, value + step));
    }
    if (
      event.key === "ArrowLeft" ||
      event.key === "ArrowDown"
    ) {
      event.preventDefault();
      onChange(Math.max(min, value - step));
    }
    if (event.key === "Home") {
      event.preventDefault();
      onChange(min);
    }
    if (event.key === "End") {
      event.preventDefault();
      onChange(max);
    }
  }

  return (
    <div className="setup-circle-control">
      <div
        ref={controlRef}
        className="setup-circle-knob"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} ${unit}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onKeyDown={handleKeyDown}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <linearGradient
              id={`${id}-progress`}
              x1="12"
              y1="8"
              x2="108"
              y2="112"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#a78d74" />
              <stop offset="1" stopColor="#725c48" />
            </linearGradient>
            <filter id={`${id}-shadow`} x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow
                dx="0"
                dy="2"
                stdDeviation="2"
                floodColor="#6f5a47"
                floodOpacity="0.2"
              />
            </filter>
          </defs>
          <circle
            className="setup-circle-track"
            cx="60"
            cy="60"
            r={radius}
          />
          <circle
            className="setup-circle-progress"
            cx="60"
            cy="60"
            r={radius}
            stroke={`url(#${id}-progress)`}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            filter={`url(#${id}-shadow)`}
          />
        </svg>

        <span
          className="setup-circle-thumb"
          style={{ transform: `rotate(${ratio * 360}deg)` }}
          aria-hidden="true"
        >
          <i />
        </span>

        <div className="setup-circle-face" aria-hidden="true">
          {icon}
          <strong>{value}</strong>
          <small>{unit}</small>
        </div>
      </div>
      <span className="setup-circle-label">{label}</span>
    </div>
  );
}

function SetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [roles, setRoles] = useState<Role[]>([]);
  const [roleSlug, setRoleSlug] = useState(
    searchParams.get("role") ?? "java-backend",
  );
  const [difficulty, setDifficulty] = useState<Difficulty>("mid");
  const [mode, setMode] = useState<InterviewMode>(() =>
    searchParams.get("mode") === "stress" ? "stress" : "practice",
  );
  const [questionCount, setQuestionCount] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const materialDrafts = useMaterialDrafts();
  const focusMaterials = searchParams.get("focus") === "materials";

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

  useEffect(() => {
    if (!focusMaterials) return;
    const timer = window.setTimeout(() => {
      document
        .getElementById("materials-heading")
        ?.scrollIntoView({ block: "start" });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [focusMaterials]);

  const selectedRole = useMemo(
    () => roles.find((role) => role.slug === roleSlug),
    [roles, roleSlug],
  );

  function selectRole(nextSlug: string) {
    const nextRole = roles.find((role) => role.slug === nextSlug);
    setRoleSlug(nextSlug);
    setFocusAreas([]);
    if (nextRole) {
      setDurationMinutes(nextRole.recommendedMinutes);
    }
  }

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

  const difficultyIndex = Math.max(
    0,
    difficulties.findIndex((item) => item.value === difficulty),
  );

  return (
    <div className="interview-setup-page rise-in">
      <h1 className="sr-only">面试准备 · 配置这次练习</h1>

      <div className="setup-layout">
        <div className="setup-column">
          <section className="setup-card setup-target-card">
            <div className="setup-card-heading">
              <div>
                <h2>面试目标</h2>
                <p>根据你的目标岗位，生成更有针对性的面试内容。</p>
              </div>
            </div>

            <div
              className="setup-role-grid"
              role="radiogroup"
              aria-label="目标岗位"
            >
              {roles.length > 0
                ? roles.map((role) => {
                    const selected = role.slug === roleSlug;
                    return (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        key={role.id}
                        disabled={loading}
                        onClick={() => selectRole(role.slug)}
                        className={cn(
                          "setup-role-card",
                          selected && "selected",
                        )}
                      >
                        <span className="setup-role-icon">
                          <RoleIcon name={role.icon} size={19} />
                        </span>
                        <span className="setup-role-copy">
                          <strong>{role.name}</strong>
                          <small>
                            {role.recommendedMinutes} 分钟 ·{" "}
                            {role.competencies.length} 项能力
                          </small>
                          <p>{role.description}</p>
                        </span>
                        <span className="setup-role-check" aria-hidden="true">
                          {selected && <Check size={13} />}
                        </span>
                      </button>
                    );
                  })
                : Array.from({ length: 4 }).map((_, index) => (
                    <span className="setup-role-card loading" key={index} />
                  ))}
            </div>

          </section>

          <section className="setup-card setup-mode-card">
            <div className="setup-card-heading">
              <div>
                <h2>选择面试模式</h2>
                <p>选择适合当前目标的训练方式。</p>
              </div>
            </div>
            <div className="setup-choice-grid setup-choice-grid-2">
              {modes.map((item) => {
                const Icon = item.icon;
                const selected = mode === item.value;
                return (
                  <button
                    type="button"
                    key={item.value}
                    onClick={() => setMode(item.value)}
                    aria-pressed={selected}
                    className={cn("setup-choice", selected && "selected")}
                  >
                    <span className="setup-choice-icon">
                      <Icon size={19} />
                    </span>
                    <span className="setup-choice-copy">
                      <strong>{item.label}</strong>
                      <small>{item.hint}</small>
                    </span>
                    <span className="setup-choice-check">
                      {selected && <Check size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <MaterialInputSection
            controller={materialDrafts}
            disabled={loading}
          />
        </div>

        <aside className="setup-preview">
          <div className="setup-preview-heading">
            <h2>本场面试预览</h2>
          </div>

          <div className="setup-orb-wrap" aria-hidden="true">
            <Image
              src="/interviewer-orb.png"
              alt=""
              width={760}
              height={295}
              priority
              className="setup-orb"
            />
          </div>

          <div className="setup-interviewer">
            <strong>AI 面试官</strong>
          </div>

          <div className="setup-preview-metrics" aria-label="本场面试概览">
            <CircularNumberControl
              id="question-count-ring"
              value={questionCount}
              min={3}
              max={8}
              step={1}
              label="面试题目"
              unit="道题"
              icon={<Layers3 size={15} />}
              onChange={setQuestionCount}
            />
            <CircularNumberControl
              id="duration-ring"
              value={durationMinutes}
              min={10}
              max={45}
              step={5}
              label="预计时长"
              unit="分钟"
              icon={<Clock3 size={15} />}
              onChange={setDurationMinutes}
            />
          </div>

          <div className="setup-preview-strength">
            <div className="setup-strength-heading">
              <span>训练强度</span>
              <strong>{difficultyLabel(difficulty)}</strong>
            </div>
            <div className="setup-strength-capsule" role="radiogroup" aria-label="训练强度">
              <span
                className="setup-strength-thumb"
                style={{
                  transform: `translateX(${difficultyIndex * 100}%)`,
                }}
                aria-hidden="true"
              />
              {difficulties.map((item, index) => (
                <button
                  type="button"
                  key={item.value}
                  role="radio"
                  aria-checked={difficulty === item.value}
                  aria-label={item.label}
                  onClick={() => setDifficulty(item.value)}
                >
                  <span>{["轻松", "标准", "挑战"][index]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setup-preview-focus">
            <div className="setup-preview-focus-heading">
              <span>
                {focusAreas.length > 0
                  ? "本场侧重"
                  : "岗位推荐（点击选择）"}
              </span>
              <small>{focusAreas.length}/3</small>
            </div>
            <div className="setup-preview-focus-chips">
              {(selectedRole?.interviewFocus ?? []).map((focus) => {
                const selected = focusAreas.includes(focus);
                return (
                  <button
                    type="button"
                    key={focus}
                    onClick={() => toggleFocus(focus)}
                    aria-pressed={selected}
                    className={cn(selected && "selected")}
                  >
                    {selected && <Check size={11} />}
                    {focus}
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            onClick={startInterview}
            disabled={loading || !selectedRole}
            className="setup-start-button"
          >
            {loading ? (
              <>
                <span className="spinner" />
                正在准备面试
              </>
            ) : (
              <>
                <span>开始面试</span>
                <span className="sr-only">进入面试间</span>
                <ArrowRight size={18} />
              </>
            )}
          </Button>
        </aside>
      </div>

      <div className="setup-mobile-action">
        <div>
          <strong>
            {questionCount} 道题 · {durationMinutes} 分钟
          </strong>
          <span>
            {selectedRole?.shortName ?? "正在读取岗位"} ·{" "}
            {modes.find((item) => item.value === mode)?.label}
          </span>
        </div>
        <Button
          onClick={startInterview}
          disabled={loading || !selectedRole}
        >
          {loading ? (
            <>
              <span className="spinner" />
              准备中
            </>
          ) : (
            <>
              开始面试
              <span className="sr-only">进入面试间</span>
              <ArrowRight size={16} />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

export default function NewInterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="interview-setup-page">
          <EmptyState className="panel" description="正在读取岗位配置……" />
        </div>
      }
    >
      <SetupContent />
    </Suspense>
  );
}
