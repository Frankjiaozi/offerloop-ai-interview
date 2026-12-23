"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  RefreshCcw,
} from "lucide-react";
import { toast } from "sonner";
import type { InterviewReport } from "@/contracts/report";
import { interviewApi } from "@/lib/api/interview";
import { QuestionReviewList } from "@/components/report/question-review-list";
import { ReportInsights } from "@/components/report/report-insights";
import { ReportOverview } from "@/components/report/report-overview";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    interviewApi
      .report(id)
      .then(setReport)
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="page-container py-20">
        <EmptyState className="panel" description="正在整理你的能力报告……" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="page-container py-20">
        <EmptyState
          className="panel"
          title="报告尚未生成"
          description="请先回到面试间结束本轮练习。"
          action={
            <Button onClick={() => router.push(`/interview/${id}`)}>
              回到面试间
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-container rise-in workspace-page report-page">
      <div className="report-toolbar">
        <Link href="/history" className="report-back-link">
          <ArrowLeft size={15} />
          返回练习记录
        </Link>
        <div className="report-toolbar-actions">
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

      <ReportOverview report={report} />
      <ReportInsights report={report} />
      <QuestionReviewList reviews={report.questionReviews} />

      <section className="report-next-card">
        <div>
          <span>NEXT ROUND</span>
          <h2>趁热再练一道？</h2>
          <p>保持同一岗位，优先选择本次建议的改进方向。</p>
        </div>
        <Button asChild>
          <Link href="/interview/new">
            开始下一轮 <ArrowRight size={15} />
          </Link>
        </Button>
      </section>
    </div>
  );
}
