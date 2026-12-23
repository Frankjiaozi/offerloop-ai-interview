"use client";

import { useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  CircleCheck,
  TriangleAlert,
} from "lucide-react";
import type { QuestionReview } from "@/contracts/report";

export function QuestionReviewList({
  reviews,
}: {
  reviews: QuestionReview[];
}) {
  const [openReview, setOpenReview] = useState<string | null>(
    reviews[0]?.questionId ?? null,
  );

  return (
    <section className="report-review-section">
      <header className="report-review-heading">
        <div>
          <span>QUESTION REVIEW</span>
          <h2>逐题复盘</h2>
          <p>展开查看你的回答、得分、建议和参考要点。</p>
        </div>
        <span>{reviews.length} 题</span>
      </header>

      <div className="report-review-card">
        {reviews.map((review, index) => {
          const open = openReview === review.questionId;
          return (
            <article
              className={`report-review-item ${open ? "open" : ""}`}
              key={review.questionId}
            >
              <button
                type="button"
                className="report-review-trigger"
                onClick={() =>
                  setOpenReview(open ? null : review.questionId)
                }
                aria-expanded={open}
              >
                <span className="report-review-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="report-review-title">
                  {review.question}
                </span>
                <span className="report-review-score">{review.score}</span>
                <ChevronDown
                  size={17}
                  className={open ? "rotated" : ""}
                />
              </button>

              {open && (
                <div className="report-review-body rise-in">
                  <span className="report-body-label">你的回答</span>
                  <div className="report-answer-box">{review.answer}</div>

                  <div className="report-review-columns">
                    <div>
                      <h4 className="positive">
                        <CircleCheck size={14} />
                        做得好的地方
                      </h4>
                      <ul>
                        {review.strengths.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="warning">
                        <TriangleAlert size={14} />
                        下次可以补充
                      </h4>
                      <ul>
                        {review.improvements.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="report-key-points">
                    <h4>
                      <BookOpenCheck size={14} />
                      参考要点
                    </h4>
                    <div>
                      {review.idealAnswerPoints.map((point) => (
                        <span key={point}>{point}</span>
                      ))}
                    </div>
                  </div>

                  <div className="report-sources">
                    <h4>
                      <BookOpenCheck size={14} />
                      本次评分参考的岗位知识
                    </h4>
                    {review.sources.length ? (
                      <div className="report-source-list">
                        {review.sources.map((source) => (
                          <div className="report-source-row" key={source.id}>
                            <div>
                              <strong>{source.title}</strong>
                              <span>{source.source}</span>
                            </div>
                            <p>{source.excerpt}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="report-no-source">
                        该题没有命中的本地知识片段，评分主要依据题目参考要点。
                      </p>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
