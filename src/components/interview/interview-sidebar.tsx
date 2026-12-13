import { Lightbulb, Sparkles, Square } from "lucide-react";
import type { InterviewSession } from "@/contracts/interview";
import { Button } from "@/components/ui/button";

interface InterviewSidebarProps {
  session: InterviewSession;
  progressPercent: number;
  questionNumber: number;
  sending: boolean;
  finishing: boolean;
  startingRecording: boolean;
  onRequestFinish: () => void;
}

export function InterviewSidebar({
  session,
  progressPercent,
  questionNumber,
  sending,
  finishing,
  startingRecording,
  onRequestFinish,
}: InterviewSidebarProps) {
  return (
    <aside className="chat-aside">
      <section className="panel aside-card">
        <div className="flex items-center justify-between">
          <h3>
            <Sparkles size={14} className="text-[var(--accent)]" />
            面试进度
          </h3>
          <span className="font-display text-lg font-bold">
            {questionNumber}/{session.questionCount}
          </span>
        </div>
        <div className="progress-track">
          <div style={{ width: `${progressPercent}%` }} />
        </div>
        {session.currentQuestion && (
          <div className="question-preview">
            <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
              Current focus
            </span>
            {session.currentQuestion.prompt}
          </div>
        )}
      </section>

      <section className="panel aside-card">
        <h3>
          <Lightbulb size={14} className="text-[var(--signal)]" />
          回答提示
        </h3>
        <div className="space-y-3 text-[11px] leading-5 text-[var(--muted)]">
          <p className="m-0">
            <strong className="text-[var(--ink-soft)]">先结论：</strong>
            用一句话正面回答，再展开原理。
          </p>
          <p className="m-0">
            <strong className="text-[var(--ink-soft)]">再取舍：</strong>
            说明方案边界、成本或失败场景。
          </p>
          <p className="m-0">
            <strong className="text-[var(--ink-soft)]">补证据：</strong>
            用项目、数据或验证方式证明判断。
          </p>
        </div>
      </section>

      <section className="panel aside-card">
        <h3>
          <Square size={13} className="text-[var(--danger)]" />
          提前结束
        </h3>
        <p className="mb-3 text-[11px] leading-5 text-[var(--muted)]">
          至少保存一条回答后，才能基于当前内容生成报告。
        </p>
        <Button
          variant="danger"
          className="w-full"
          onClick={onRequestFinish}
          disabled={sending || finishing || startingRecording}
        >
          结束并生成报告
        </Button>
      </section>
    </aside>
  );
}
