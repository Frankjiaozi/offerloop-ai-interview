"use client";

import { AudioLines, MessageSquareText } from "lucide-react";
import type {
  InterviewMessage,
  InterviewSession,
} from "@/contracts/interview";
import {
  InterviewMessageList,
  type PendingTranscriptAnswer,
} from "./interview-message-list";

interface InterviewSidebarProps {
  session: InterviewSession;
  messages?: InterviewMessage[];
  progressPercent: number;
  questionNumber: number;
  elapsedSeconds?: number;
  timeExpired?: boolean;
  sending: boolean;
  pendingAnswer?: PendingTranscriptAnswer | null;
  finishing: boolean;
  voiceConnecting: boolean;
  onRequestFinish: () => void;
}

const categoryLabels = {
  technical: "专业能力",
  project: "项目经验",
  scenario: "问题解决",
  behavior: "表达与协作",
} as const;

export function InterviewSidebar({
  session,
  messages = [],
  progressPercent,
  questionNumber,
  elapsedSeconds = session.elapsedSeconds,
  timeExpired = false,
  sending,
  pendingAnswer = null,
}: InterviewSidebarProps) {
  const remainingMinutes = Math.max(
    0,
    Math.ceil(
      (session.durationMinutes * 60 - Math.max(0, elapsedSeconds)) / 60,
    ),
  );
  const candidateTurnCount = messages.filter(
    (message) => message.role === "candidate",
  ).length;
  const answeredCount = Math.min(
    session.questionCount,
    Math.max(session.currentQuestionIndex, candidateTurnCount),
  );
  const displayedProgress = Math.max(
    progressPercent,
    Math.min(1, answeredCount / Math.max(session.questionCount, 1)) * 100,
  );
  const currentDimension = session.currentQuestion
    ? categoryLabels[session.currentQuestion.category]
    : "综合能力";

  return (
    <aside className="room-transcript-panel">
      <div className="room-transcript-heading">
        <div>
          <MessageSquareText size={19} />
          <h2>实时转录</h2>
        </div>
        <span>
          <AudioLines size={18} />
          <span className="sr-only">语音活动指示</span>
        </span>
      </div>

      <div className="room-transcript-body">
        {messages.length === 0 && !pendingAnswer ? (
          <div className="room-transcript-empty">
            <span>对话开始后，回答与面试官追问会实时显示在这里。</span>
          </div>
        ) : (
          <InterviewMessageList
            messages={messages}
            sending={sending}
            pendingAnswer={pendingAnswer}
            plain
          />
        )}
      </div>

      <div className="room-transcript-progress">
        <div>
          <span>本场进度</span>
          <strong>{Math.round(displayedProgress)}% 完成</strong>
        </div>
        <div className="room-progress-track">
          <div style={{ width: `${displayedProgress}%` }} />
        </div>
      </div>

      <div className="room-transcript-stats">
        <div>
          <strong>
            {String(Math.min(questionNumber, session.questionCount)).padStart(
              2,
              "0",
            )}{" "}
            / {String(session.questionCount).padStart(2, "0")}
          </strong>
          <span>已完成 {answeredCount} 题</span>
        </div>
        <div>
          <strong>{timeExpired ? "00" : `约 ${remainingMinutes}`} 分钟</strong>
          <span>{timeExpired ? "时间已到" : "剩余时间"}</span>
        </div>
        <div>
          <strong>{currentDimension}</strong>
          <span>当前维度</span>
        </div>
      </div>
    </aside>
  );
}
