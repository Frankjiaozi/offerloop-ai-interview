"use client";

import { useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  CircleCheck,
  TriangleAlert,
} from "lucide-react";
import type { QuestionReview } from "@/contracts/report";
import { Badge } from "@/components/ui/badge";

export function QuestionReviewList({
  reviews,
}: {
  reviews: QuestionReview[];
}) {
  const [openReview, setOpenReview] = useState<string | null>(
    reviews[0]?.questionId ?? null,
  );

  return (
    <>
      <div className="section-heading">
        <div>
          <h2>逐题复盘</h2>
          <p>展开查看你的回答、得分、建议和参考要点。</p>
        </div>
        <Badge tone="accent">{reviews.length} 题</Badge>
      </div>

      <section className="panel p-6">
        {reviews.map((review, index) => {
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
    </>
  );
}
