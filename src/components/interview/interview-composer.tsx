import type { KeyboardEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isImeComposing } from "@/lib/keyboard";
import type { InterviewAudioController } from "./use-interview-audio";
import {
  InterviewAudioDetails,
  InterviewAudioTrigger,
} from "./interview-audio-controls";

export const MAX_ANSWER_LENGTH = 5000;

interface InterviewComposerProps {
  input: string;
  sending: boolean;
  isComplete: boolean;
  timeExpired: boolean;
  audio: InterviewAudioController;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onRequestFinish: () => void;
}

export function InterviewComposer({
  input,
  sending,
  isComplete,
  timeExpired,
  audio,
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
                audio.listening
                  ? "正在录音，说完后点击麦克风停止并识别"
                  : audio.startingRecording
                    ? "正在打开麦克风……"
                    : audio.transcribing
                      ? "正在上传阿里云识别，请稍候……"
                      : "输入你的回答，或点击麦克风录一段话。"
              }
              disabled={sending}
            />
            <div className="composer-tools">
              <InterviewAudioTrigger audio={audio} />
              <Button
                size="icon"
                onClick={onSend}
                disabled={
                  sending ||
                  audio.startingRecording ||
                  audio.transcribing ||
                  input.trim().length < 2
                }
                aria-label="发送回答"
              >
                {sending ? <span className="spinner" /> : <Send size={17} />}
              </Button>
            </div>
          </div>
          <InterviewAudioDetails audio={audio} />
          <div className="mt-2 flex justify-between px-1 text-[10px] text-[var(--muted)]">
            <span>Enter 发送 · Shift + Enter 换行</span>
            <span>
              {input.length}/{MAX_ANSWER_LENGTH}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
