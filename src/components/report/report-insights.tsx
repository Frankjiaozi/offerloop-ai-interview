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
      <div className="report-insight-grid report-insight-grid-primary">
        <section className="report-section-card report-dimensions-card">
          <div className="report-section-heading">
            <div>
              <span>FIVE DIMENSIONS</span>
              <h2>五维能力</h2>
            </div>
            <Target size={19} />
          </div>
          <div className="report-dimensions">
            {report.dimensions.map((dimension) => (
              <div className="report-dimension" key={dimension.key}>
                <div className="report-dimension-row">
                  <span>{dimension.label}</span>
                  <div className="report-bar-track">
                    <div
                      className="report-bar-fill"
                      style={{ width: `${dimension.score}%` }}
                    />
                  </div>
                  <strong>{dimension.score}</strong>
                </div>
                <p>{dimension.feedback}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="report-section-card report-plan-card">
          <div className="report-section-heading">
            <div>
              <span>ACTION PLAN</span>
              <h2>下一步怎么练</h2>
            </div>
            <Sparkles size={19} />
          </div>
          <div className="report-action-list">
            {report.actionPlan.map((action, index) => (
              <div key={action}>
                <span>{index + 1}</span>
                <p>{action}</p>
              </div>
            ))}
          </div>
          <div className="report-tip">
            <Lightbulb size={15} />
            <span>
              下次练习前，先用 2 分钟口头复述今天得分最低的维度，再进入新题。
            </span>
          </div>
        </section>
      </div>

      <div className="report-insight-grid report-insight-grid-secondary">
        <section className="report-section-card">
          <div className="report-section-heading compact">
            <div>
              <span>STRENGTHS</span>
              <h2>
                <CircleCheck size={18} />
                本次亮点
              </h2>
            </div>
          </div>
          <div className="report-point-list">
            {report.strengths.map((strength) => (
              <div key={strength}>
                <CircleCheck size={15} />
                <span>{strength}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="report-section-card">
          <div className="report-section-heading compact">
            <div>
              <span>PRIORITIES</span>
              <h2>
                <TriangleAlert size={18} />
                优先改进
              </h2>
            </div>
          </div>
          <div className="report-point-list report-point-list-warning">
            {report.improvements.map((improvement) => (
              <div key={improvement}>
                <CircleDot size={15} />
                <span>{improvement}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
