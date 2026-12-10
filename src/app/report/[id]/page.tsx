"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  CircleCheck,
  CircleDot,
  Download,
  Lightbulb,
  RefreshCcw,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import type { InterviewReport } from "@/contracts";
import { api } from "@/lib/api";
import { AppShell } from "@/components/app-shell";
import { ScoreRing } from "@/components/score-ring";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [openReview, setOpenReview] = useState<string | null>(null);

  useEffect(() => {
    api
      .report(id)
      .then((data) => {
        setReport(data);
        setOpenReview(data.questionReviews[0]?.questionId ?? null);
      })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <AppShell>
        <div className="page-container py-20">
          <div className="panel empty-state">
            <p>正在整理你的能力报告……</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!report) {
    return (
      <AppShell>
        <div className="page-container py-20">
          <div className="panel empty-state">
            <div>
              <h3>报告尚未生成</h3>
              <p>请先回到面试间结束本轮练习。</p>
              <Button className="mt-5" onClick={() => router.push(`/interview/${id}`)}>
                回到面试间
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const completionLabels = {
    all_questions: "按计划完成",
    manual: "提前结束",
    timeout: "超时结束",
  } as const;

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost" className="-ml-3">
            <Link href="/history">
              <ArrowLeft size={15} />
              返回练习记录
            </Link>
          </Button>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => window.print()}
              className="print:hidden"
            >
              <Download size={15} />
              导出 / 打印
            </Button>
            <Button asChild className="print:hidden">
              <Link href="/interview/new">
                <RefreshCcw size={15} />
                再练一次
              </Link>
            </Button>
          </div>
        </div>

        <section className="panel report-hero">
          <ScoreRing score={report.overallScore} />
          <div className="report-hero-copy">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{report.roleName}</Badge>
              <Badge tone="signal">{report.level}</Badge>
              <Badge>{report.provider === "llm" ? "AI 深度评估" : "本地规则评估"}</Badge>
              <Badge>
                {completionLabels[report.completion.reason]} ·{" "}
                {report.completion.answeredQuestions}/
                {report.completion.totalQuestions} 题
              </Badge>
            </div>
            <h1>这次面试，你已经比开始前更清楚。</h1>
            <p>{report.summary}</p>
            <p className="mt-3 text-[11px] text-[var(--muted)]">
              生成时间：{formatDate(report.generatedAt)} · 五维评估与逐题复盘已保存
            </p>
          </div>
        </section>

        <div className="two-col mt-5">
          <section className="panel p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">五维能力</h2>
              <Target size={18} className="text-[var(--accent)]" />
            </div>
            <div className="mt-4">
              {report.dimensions.map((dimension) => (
                <div key={dimension.key}>
                  <div className="dimension-row">
                    <span>{dimension.label}</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${dimension.score}%` }}
                      />
                    </div>
                    <strong>{dimension.score}</strong>
                  </div>
                  <p className="-mt-1 ml-[116px] text-[11px] leading-5 text-[var(--muted)]">
                    {dimension.feedback}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="panel p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">下一步怎么练</h2>
              <Sparkles size={18} className="text-[var(--signal)]" />
            </div>
            <div className="mt-5 space-y-4">
              {report.actionPlan.map((action, index) => (
                <div className="flex gap-3" key={action}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-display text-xs font-bold text-[var(--accent)]">
                    {index + 1}
                  </span>
                  <p className="m-0 pt-1 text-sm leading-6 text-[var(--ink-soft)]">
                    {action}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-2xl bg-[var(--signal-soft)] p-4 text-xs leading-6 text-[#88411d]">
              <Lightbulb size={15} className="mb-1 inline-block" />
              下次练习前，先用 2 分钟口头复述今天得分最低的维度，再进入新题。
            </div>
          </section>
        </div>

        <div className="two-col mt-5">
          <section className="panel p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <CircleCheck size={18} className="text-[var(--accent)]" />
              本次亮点
            </h2>
            <div className="mt-4 space-y-3">
              {report.strengths.map((strength) => (
                <div className="flex gap-2 text-sm leading-6" key={strength}>
                  <CircleCheck
                    size={15}
                    className="mt-1 shrink-0 text-[var(--accent)]"
                  />
                  <span>{strength}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="panel p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <TriangleAlert size={18} className="text-[var(--signal)]" />
              优先改进
            </h2>
            <div className="mt-4 space-y-3">
              {report.improvements.map((improvement) => (
                <div className="flex gap-2 text-sm leading-6" key={improvement}>
                  <CircleDot
                    size={15}
                    className="mt-1 shrink-0 text-[var(--signal)]"
                  />
                  <span>{improvement}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="section-heading">
          <div>
            <h2>逐题复盘</h2>
            <p>展开查看你的回答、得分、建议和参考要点。</p>
          </div>
          <Badge tone="accent">{report.questionReviews.length} 题</Badge>
        </div>

        <section className="panel p-6">
          {report.questionReviews.map((review, index) => {
            const open = openReview === review.questionId;
            return (
              <article className="accordion-item" key={review.questionId}>
                <button
                  type="button"
                  className="accordion-trigger"
                  onClick={() =>
                    setOpenReview(open ? null : review.questionId)
                  }
                >
                  <span className="accordion-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="accordion-title">{review.question}</span>
                  <span className="font-display text-lg font-bold text-[var(--accent)]">
                    {review.score}
                  </span>
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open && (
                  <div className="accordion-body rise-in">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      你的回答
                    </div>
                    <div className="answer-box">{review.answer}</div>
                    <div className="grid gap-5 md:grid-cols-2">
                      <div>
                        <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--accent)]">
                          <CircleCheck size={13} />
                          做得好的地方
                        </h4>
                        <ul className="m-0 space-y-1 pl-4 text-xs leading-5">
                          {review.strengths.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--signal)]">
                          <TriangleAlert size={13} />
                          下次可以补充
                        </h4>
                        <ul className="m-0 space-y-1 pl-4 text-xs leading-5">
                          {review.improvements.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="mt-5 rounded-2xl border border-[rgba(20,107,79,0.1)] bg-[var(--accent-soft)] p-4">
                      <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--accent-ink)]">
                        <BookOpenCheck size={13} />
                        参考要点
                      </h4>
                      <div className="chip-row">
                        {review.idealAnswerPoints.map((point) => (
                          <Badge key={point}>{point}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4">
                      <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--ink-soft)]">
                        <BookOpenCheck size={13} />
                        本次评分参考的岗位知识
                      </h4>
                      {review.sources.length ? (
                        <div className="space-y-2">
                          {review.sources.map((source) => (
                            <div
                              className="rounded-xl border border-[var(--line)] bg-white/55 p-3"
                              key={source.id}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold">
                                  {source.title}
                                </span>
                                <Badge>{source.source}</Badge>
                              </div>
                              <p className="mb-0 mt-2 text-[11px] leading-5 text-[var(--muted)]">
                                {source.excerpt}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--muted)]">
                          该题没有命中的本地知识片段，评分主要依据题目参考要点。
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        <section className="panel-strong mt-5 flex flex-col items-center justify-between gap-4 p-6 text-center sm:flex-row sm:text-left">
          <div>
            <h2 className="font-display text-2xl font-bold">趁热再练一道？</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              保持同一岗位，优先选择本次建议的改进方向。
            </p>
          </div>
          <Button asChild>
            <Link href="/interview/new">
              开始下一轮 <ArrowRight size={15} />
            </Link>
          </Button>
        </section>
      </div>
    </AppShell>
  );
}
