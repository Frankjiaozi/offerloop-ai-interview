import { useEffect, useRef } from "react";
import { Bot, UserRound, Volume2 } from "lucide-react";
import { toast } from "sonner";
import type { InterviewMessage } from "@/contracts/interview";

const SPEECH_LANGUAGE =
  process.env.NEXT_PUBLIC_SPEECH_LANGUAGE || "zh-CN";

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    toast.error("当前浏览器不支持语音播报");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LANGUAGE;
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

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

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, []);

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
              {message.role === "interviewer" && (
                <button
                  type="button"
                  className="ml-2 inline-flex align-middle text-[var(--accent)]"
                  onClick={() => speak(message.content)}
                  aria-label="朗读这条消息"
                >
                  <Volume2 size={12} />
                </button>
              )}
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
