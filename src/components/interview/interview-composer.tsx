"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Send,
  Square,
} from "lucide-react";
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

function statusText({
  voice,
  sending,
}: Pick<InterviewComposerProps, "voice" | "sending">) {
  if (voice.status === "connecting") return "正在连接实时语音，请允许使用麦克风";
  if (voice.submitting || sending) return "正在提交回答并整理下一题";
  if (voice.pendingRetry) {
    return voice.connected
      ? "上一轮提交结果未知；请保持原文不变后重试"
      : "语音连接已断开；重新连接后才能重试上一轮回答";
  }
  if (voice.awaitingResubmit) {
    return voice.connected
      ? "回答未保存；可修改草稿后点击“重新提交”"
      : "语音连接已断开；重新连接后可继续编辑并提交";
  }
  if (voice.botSpeaking) {
    return "面试官正在说话；点击“开始回答”即可打断并作答";
  }
  if (voice.connected && !voice.microphoneMuted) {
    return "正在录入回答，可直接用键盘修改；完成后点击“回答完毕”";
  }
  if (voice.connected) {
    return "麦克风已关闭；点击“开始回答”后开始录入";
  }
  return "点击“开始回答”开始语音，或输入文字后点击“下一题”";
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
  const canSubmit =
    !sending &&
    !voice.connected &&
    !voice.pendingRetry &&
    !voice.awaitingResubmit &&
    voice.status !== "connecting" &&
    input.trim().length >= 2;
  const displayedAnswer = input;
  const answerInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = answerInputRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(
      240,
      Math.max(112, textarea.scrollHeight),
    )}px`;
  }, [displayedAnswer]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !isImeComposing(event)
    ) {
      event.preventDefault();
      if (canSubmit) onSend();
    }
  }

  return (
    <div
      className={`room-composer ${voice.connected ? "voice-live" : ""} ${
        isComplete ? "complete" : ""
      }`}
    >
      {isComplete ? (
        <div className="room-complete-card">
          <div>
            <CheckCircle2 size={20} />
            <span>
              <strong>
                {timeExpired ? "面试时间已到" : "本轮问题已全部完成"}
              </strong>
              <small>
                {timeExpired
                  ? "报告会标记为超时结束，并基于已保存的回答完成评估。"
                  : "生成报告后，系统会逐题分析技术正确性、知识深度、表达与岗位匹配度。"}
              </small>
            </span>
          </div>
          <Button
            onClick={onRequestFinish}
            disabled={voice.pendingRetry}
          >
            生成能力报告
          </Button>
        </div>
      ) : (
        <>
          <div
            className={`room-answer-box ${
              voice.connected ? "voice-input" : ""
            }`}
          >
            <textarea
              ref={answerInputRef}
              rows={5}
              maxLength={MAX_ANSWER_LENGTH}
              aria-label="面试回答"
              aria-live="polite"
              value={displayedAnswer}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                voice.status === "connecting"
                  ? "正在连接实时语音面试……"
                  : voice.pendingRetry
                    ? "上一轮提交结果未知，请保持原文并重试"
                    : voice.awaitingResubmit
                      ? "可以修改这张回答，再点击“重新提交”"
                      : voice.connected
                        ? voice.microphoneMuted
                          ? "麦克风已关闭；点击“开始回答”后开始录入"
                          : "正在录入，可直接用键盘修改回答；完成后点击“回答完毕”"
                        : "也可以在这里输入文字回答，Enter 发送"
              }
              disabled={sending || voice.submitting || voice.pendingRetry}
            />
            <span className="room-answer-count">
              {displayedAnswer.length}/{MAX_ANSWER_LENGTH}
            </span>
            <button
              type="button"
              className="room-answer-send"
              onClick={onSend}
              disabled={!canSubmit}
              aria-label="发送回答"
            >
              {sending ? <span className="spinner" /> : <Send size={16} />}
            </button>
          </div>

          <div className="room-action-row">
            {voice.connected ? (
              <span className="room-control-spacer" aria-hidden="true" />
            ) : (
              <button
                type="button"
                className="room-control-button room-next-button"
                onClick={onSend}
                disabled={!canSubmit}
                aria-label="下一题"
              >
                <span>下一题</span>
                <ArrowRight size={17} />
              </button>
            )}

            <div className="room-mic-wrap">
              <InterviewVoiceTrigger
                voice={voice}
                answerText={displayedAnswer}
              />
            </div>

            <button
              type="button"
              className="room-control-button room-end-button"
              onClick={onRequestFinish}
              disabled={
                sending ||
                voice.status === "connecting" ||
                voice.pendingRetry
              }
              aria-label="结束并生成报告"
            >
              <Square size={15} />
              <span>结束面试</span>
            </button>
          </div>

          <div className="room-composer-status" role="status" aria-live="polite">
            <span
              className={
                voice.userSpeaking ||
                voice.botSpeaking ||
                voice.submitting ||
                sending
                  ? "active"
                  : ""
              }
            />
            {statusText({ voice, sending })}
          </div>
          <InterviewVoiceDetails voice={voice} />
        </>
      )}
    </div>
  );
}
