import {
  CircleCheck,
  CircleDot,
  Lightbulb,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react";
import type { InterviewReport } from "@/contracts/report";

export function ReportInsights({ report }: { report: InterviewReport }) {
  return (
    <>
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
    </>
  );
}
