import { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCheck,
  LoaderCircle,
  Send,
  UserRound,
} from "lucide-react";
import type { InterviewMessage } from "@/contracts/interview";

export interface PendingTranscriptAnswer {
  text: string;
  inputMode: "text" | "voice";
}

interface InterviewMessageListProps {
  messages: InterviewMessage[];
  sending: boolean;
  plain?: boolean;
  pendingAnswer?: PendingTranscriptAnswer | null;
}

export function InterviewMessageList({
  messages,
  sending,
  plain = false,
  pendingAnswer = null,
}: InterviewMessageListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [initialMessageIds] = useState(
    () => new Set(messages.map((message) => message.id)),
  );
  const latestNewCandidate = [...messages]
    .reverse()
    .find(
      (message) =>
        message.role === "candidate" &&
        !initialMessageIds.has(message.id),
    );
  const showPendingAnswer =
    Boolean(pendingAnswer) &&
    latestNewCandidate?.content !== pendingAnswer?.text;

  useEffect(() => {
    const node = scrollRef.current;
    if (node) {
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    }
  }, [messages.length, pendingAnswer?.text, sending]);

  return (
    <div
      className={`chat-scroll ${plain ? "transcript-message-stream" : ""}`}
      ref={scrollRef}
      aria-live="polite"
    >
      {messages.map((message) => {
        const candidate = message.role === "candidate";
        return (
          <div
            className={`message-row ${candidate ? "candidate" : "interviewer"} ${
              plain ? "plain" : ""
            } ${
              !initialMessageIds.has(message.id) ? "is-entering" : ""
            }`}
            key={message.id}
          >
            <div className="message-avatar">
              {candidate ? (
                <UserRound size={17} />
              ) : (
                <Bot size={17} />
              )}
            </div>
            <div className="message-content">
              <div className="message-bubble">{message.content}</div>
              <div className="message-meta">
                <span>
                  {candidate ? "我" : "AI 面试官"}
                  {message.isFollowUp ? " · 追问" : ""}
                  {message.inputMode === "voice" ? " · 语音转写" : ""}
                </span>
                {candidate && (
                  <span className="message-delivery">
                    <CheckCheck size={12} strokeWidth={2.4} />
                    已发送
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {showPendingAnswer && pendingAnswer && (
        <div
          className={`message-row candidate pending ${
            plain ? "plain" : ""
          }`}
          aria-label={`正在发送回答：${pendingAnswer.text}`}
        >
          <div className="message-avatar">
            <UserRound size={17} />
          </div>
          <div className="message-content">
            <div className="message-bubble">
              <span>{pendingAnswer.text}</span>
              <Send size={14} aria-hidden="true" />
            </div>
            <div className="message-meta">
              <span className="message-sending">
                <LoaderCircle size={12} aria-hidden="true" />
                正在发送
                {pendingAnswer.inputMode === "voice" ? " · 语音转写" : ""}
              </span>
            </div>
          </div>
        </div>
      )}
      {sending && (
        <div
          className={`message-row interviewer waiting ${
            plain ? "plain" : ""
          }`}
        >
          <div className="message-avatar">
            <Bot size={17} />
          </div>
          <div className="message-content">
            <div className="message-bubble text-muted">
              <span className="message-typing-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              正在结合你的回答和岗位知识整理追问……
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
