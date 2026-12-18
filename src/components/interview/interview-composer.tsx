import type { KeyboardEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isImeComposing } from "@/lib/keyboard";
import type { RealtimeInterviewVoiceController } from "./use-realtime-interview-voice";
import {
  InterviewVoiceDetails,
  InterviewVoiceTrigger,
} from "./interview-voice-controls";

export const MAX_ANSWER_LENGTH = 5000;

interface InterviewComposerProps {
  input: string;
  sending: boolean;
  isComplete: boolean;
  timeExpired: boolean;
  voice: RealtimeInterviewVoiceController;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onRequestFinish: () => void;
}

export function InterviewComposer({
  input,
  sending,
  isComplete,
  timeExpired,
  voice,
  onInputChange,
  onSend,
  onRequestFinish,
}: InterviewComposerProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !isImeComposing(event)
    ) {
      event.preventDefault();
      onSend();
    }
  }

  return (
    <div className="chat-composer">
      {isComplete ? (
        <div className="flex flex-col items-center gap-3 py-3 text-center">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--accent)]">
            <CheckCircle2 size={18} />
            {timeExpired ? "面试时间已到" : "已答完本轮问题"}
          </div>
          <p className="max-w-lg text-xs leading-5 text-[var(--muted)]">
            {timeExpired
              ? "现在生成报告，报告会标记为超时结束，并基于已保存的回答完成评估。"
              : "现在生成报告，系统会逐题分析技术正确性、知识深度、逻辑、表达和岗位匹配度。"}
          </p>
          <Button onClick={onRequestFinish}>生成能力报告</Button>
        </div>
      ) : (
        <>
          <div className="composer-box">
            <textarea
              maxLength={MAX_ANSWER_LENGTH}
              aria-label="面试回答"
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                voice.status === "connecting"
                  ? "正在连接实时语音面试……"
                  : voice.connected
                    ? voice.botSpeaking
                      ? "面试官正在说话，直接开口即可打断"
                      : "直接开口回答，系统会自动提交并播报面试官追问"
                    : "输入你的回答，或点击麦克风开始实时语音面试。"
              }
              disabled={sending || voice.connected}
            />
            <div className="composer-tools">
              <InterviewVoiceTrigger voice={voice} />
              <Button
                size="icon"
                onClick={onSend}
                disabled={
                  sending ||
                  voice.connected ||
                  voice.status === "connecting" ||
                  input.trim().length < 2
                }
                aria-label="发送回答"
              >
                {sending ? <span className="spinner" /> : <Send size={17} />}
              </Button>
            </div>
          </div>
          <InterviewVoiceDetails voice={voice} />
          <div className="mt-2 flex justify-between px-1 text-[10px] text-[var(--muted)]">
            <span>
              {voice.connected
                ? "实时语音模式 · 直接开口即可回答"
                : "Enter 发送 · Shift + Enter 换行"}
            </span>
            <span>
              {input.length}/{MAX_ANSWER_LENGTH}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
