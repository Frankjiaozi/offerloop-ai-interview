import type { InterviewReport } from "@/contracts/report";
import { ScoreRing } from "@/components/score-ring";
import { Badge } from "@/components/ui/badge";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function ReportOverview({ report }: { report: InterviewReport }) {
  const completionLabels = {
    all_questions: "按计划完成",
    manual: "提前结束",
    timeout: "超时结束",
  } as const;

  return (
    <section className="report-overview-card">
      <ScoreRing score={report.overallScore} />
      <div className="report-overview-copy">
        <div className="report-meta-tags">
          <Badge tone="accent">{report.roleName}</Badge>
          <Badge tone="signal">{report.level}</Badge>
          <Badge>
            {report.provider === "llm" ? "AI 深度评估" : "本地规则评估"}
          </Badge>
          <Badge>
            {completionLabels[report.completion.reason]} ·{" "}
            {report.completion.answeredQuestions}/
            {report.completion.totalQuestions} 题
          </Badge>
        </div>
        <span className="report-overview-kicker">INTERVIEW REPORT</span>
        <h1>这次面试，你已经比开始前更清楚。</h1>
        <p>{report.summary}</p>
        <small>
          生成时间：{formatDate(report.generatedAt)} · 五维评估与逐题复盘已保存
        </small>
      </div>
    </section>
  );
}
