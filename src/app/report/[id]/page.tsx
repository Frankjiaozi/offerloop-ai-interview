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
import { AppShell } from "@/components/app-shell";
import { QuestionReviewList } from "@/components/report/question-review-list";
import { ReportInsights } from "@/components/report/report-insights";
import { ReportOverview } from "@/components/report/report-overview";
import { Button } from "@/components/ui/button";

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
              <Button
                className="mt-5"
                onClick={() => router.push(`/interview/${id}`)}
              >
                回到面试间
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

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

        <ReportOverview report={report} />
        <ReportInsights report={report} />
        <QuestionReviewList reviews={report.questionReviews} />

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
