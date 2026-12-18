import { useEffect, useRef } from "react";
import { Bot, UserRound } from "lucide-react";
import type { InterviewMessage } from "@/contracts/interview";

interface InterviewMessageListProps {
  messages: InterviewMessage[];
  sending: boolean;
}

export function InterviewMessageList({
  messages,
  sending,
}: InterviewMessageListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) {
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    }
  }, [messages.length, sending]);

  return (
    <div className="chat-scroll" ref={scrollRef} aria-live="polite">
      {messages.map((message) => (
        <div
          className={`message-row ${
            message.role === "candidate" ? "candidate" : ""
          }`}
          key={message.id}
        >
          <div className="message-avatar">
            {message.role === "candidate" ? (
              <UserRound size={17} />
            ) : (
              <Bot size={17} />
            )}
          </div>
          <div>
            <div className="message-bubble">{message.content}</div>
            <div
              className={`message-meta ${
                message.role === "candidate" ? "text-right" : ""
              }`}
            >
              {message.role === "candidate" ? "你" : "面试官"}
              {message.isFollowUp ? " · 追问" : ""}
              {message.inputMode === "voice" ? " · 语音转写" : ""}
            </div>
          </div>
        </div>
      ))}
      {sending && (
        <div className="message-row">
          <div className="message-avatar">
            <Bot size={17} />
          </div>
          <div className="message-bubble text-[var(--muted)]">
            正在结合你的回答和岗位知识整理追问……
          </div>
        </div>
      )}
    </div>
  );
}
