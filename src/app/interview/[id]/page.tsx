"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  AudioLines,
  Clock3,
  LogOut,
  MicOff,
  Pause,
  Play,
} from "lucide-react";
import { toast } from "sonner";
import { FinishInterviewDialog } from "@/components/interview/finish-interview-dialog";
import { InterviewComposer } from "@/components/interview/interview-composer";
import type { PendingTranscriptAnswer } from "@/components/interview/interview-message-list";
import { InterviewSidebar } from "@/components/interview/interview-sidebar";
import { InterviewerSpeechStream } from "@/components/interview/interviewer-speech-stream";
import { useInterviewSession } from "@/components/interview/use-interview-session";
import { useRealtimeInterviewVoice } from "@/components/interview/use-realtime-interview-voice";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { mergeVoiceTranscriptIntoDraft } from "@/lib/realtime-voice";
import { formatDuration } from "@/lib/utils";

// 球体依赖 WebGL，只在浏览器里渲染；加载完成前先用原来的静态图占位。
const InterviewerOrb = dynamic(
  () =>
    import("@/components/interview/interviewer-orb").then(
      (mod) => mod.InterviewerOrb,
    ),
  {
    ssr: false,
    loading: () => (
      <img className="interviewer-orb" src="/interviewer-orb.png" alt="" />
    ),
  },
);

function modeLabel(value: "practice" | "stress") {
  return value === "stress" ? "压力面试" : "自由模拟";
}

export default function InterviewRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [input, setInput] = useState("");
  const [finishConfirm, setFinishConfirm] = useState(false);
  const [showVoiceWaveform, setShowVoiceWaveform] = useState(false);
  const [pendingTextAnswer, setPendingTextAnswer] =
    useState<PendingTranscriptAnswer | null>(null);
  const room = useInterviewSession(id);
  const isPaused = Boolean(room.session?.pausedAt);
  const latestInterviewerMessage =
    [...(room.session?.messages ?? [])]
      .reverse()
      .find((message) => message.role === "interviewer") ?? null;
  const voice = useRealtimeInterviewVoice({
    interviewId: id,
    initialAssistantMessage: latestInterviewerMessage
      ? {
          id: latestInterviewerMessage.id,
          text: latestInterviewerMessage.content,
        }
      : null,
    async onFinalTranscript(text, turnId) {
      if (room.isComplete) {
        return {
          speak: null,
          retryable: false,
          editable: false,
          errorMessage: null,
        };
      }
      const outcome = await room.submitAnswer(text, "voice", turnId);
      if (!outcome.applied || !outcome.interviewerMessage) {
        return {
          speak: null,
          retryable: outcome.retryable,
          editable: outcome.editable,
          errorMessage: outcome.errorMessage,
        };
      }
      return {
        speak: {
          utteranceId: outcome.interviewerMessage.id,
          replyToTurnId: turnId,
          text: outcome.interviewerMessage.content,
        },
        retryable: false,
        editable: false,
        errorMessage: null,
      };
    },
    onVoiceTranscript(previousTranscript, nextTranscript) {
      setInput((current) =>
        mergeVoiceTranscriptIntoDraft(
          current,
          previousTranscript,
          nextTranscript,
        ),
      );
    },
    onAnswerAccepted() {
      setInput("");
    },
  });
  const autoVoiceConnectAttemptedRef = useRef(false);

  useEffect(() => {
    if (
      !room.session ||
      room.session.pausedAt ||
      room.isComplete ||
      autoVoiceConnectAttemptedRef.current ||
      voice.status !== "disconnected"
    ) {
      return;
    }
    autoVoiceConnectAttemptedRef.current = true;
    void voice.connect();
  }, [
    room.isComplete,
    room.session,
    room.session?.pausedAt,
    voice.connect,
    voice.status,
  ]);

  useEffect(() => {
    if (room.isComplete && voice.connected) {
      void voice.disconnect();
    }
  }, [room.isComplete, voice.connected, voice.disconnect]);

  useEffect(() => {
    if (!voice.pendingRetry) return;
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventUnload);
    return () => window.removeEventListener("beforeunload", preventUnload);
  }, [voice.pendingRetry]);

  async function sendAnswer() {
    const session = room.session;
    if (
      !session ||
      !input.trim() ||
      room.sending ||
      session.pausedAt ||
      voice.status === "connecting" ||
      voice.connected ||
      voice.pendingRetry ||
      voice.awaitingResubmit
    ) {
      return;
    }
    const deadlineReached = Date.now() >= Date.parse(session.deadlineAt);
    if (deadlineReached) {
      toast.error("本次面试时间已到，请先生成能力报告");
      return;
    }

    const content = input.trim();
    setPendingTextAnswer({ text: content, inputMode: "text" });
    try {
      const outcome = await room.submitAnswer(content, "text");
      if (outcome.applied) {
        setInput("");
        if (outcome.interviewerMessage) {
          voice.speak({
            utteranceId: outcome.interviewerMessage.id,
            text: outcome.interviewerMessage.content,
          });
        }
      }
    } finally {
      setPendingTextAnswer(null);
    }
  }

  async function toggleInterviewPause() {
    if (
      !room.session ||
      room.pauseUpdating ||
      room.sending ||
      room.finishing ||
      voice.status === "connecting"
    ) {
      return;
    }
    if (isPaused) {
      const resumed = await room.setPaused(false);
      if (!resumed) return;
      voice.resumeInterview();
      if (voice.status === "disconnected") void voice.connect();
      return;
    }
    voice.pauseInterview();
    const paused = await room.setPaused(true);
    if (!paused) voice.resumeInterview();
  }

  function requestFinish() {
    if (voice.pendingRetry) {
      toast.error("上一轮回答提交结果未知，请先重试后再结束面试");
      return;
    }
    setFinishConfirm(true);
  }

  async function finishInterview() {
    if (
      !room.session ||
      room.finishing ||
      room.sending ||
      voice.status === "connecting" ||
      voice.pendingRetry
    ) {
      if (voice.pendingRetry) {
        toast.error("上一轮回答提交结果未知，请先重试后再结束面试");
      }
      return;
    }
    if (voice.connected) {
      await voice.disconnect();
    }
    const completed = await room.finishInterview();
    if (!completed) {
      setFinishConfirm(false);
    }
  }

  if (room.loading) {
    return (
      <div className="interview-room-page">
        <div className="room-state-card">
          <EmptyState description="正在连接面试间……" />
        </div>
      </div>
    );
  }

  if (!room.session) {
    return (
      <div className="interview-room-page">
        <div className="room-state-card">
          <EmptyState
            title="无法加载这场面试"
            description="会话可能已删除，或者链接不完整。"
            action={
              <Button onClick={() => router.push("/history")}>
                返回练习记录
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const { session } = room;
  const interviewerSpeech =
    latestInterviewerMessage?.content.trim() ||
    session.currentQuestion?.prompt?.trim() ||
    (room.isComplete
      ? room.timeExpired
        ? "面试时间已到，可以生成当前能力报告。"
        : "所有问题已经完成，可以生成能力报告。"
      : "正在准备下一道面试题……");
  const interviewerSpeechStreaming = !room.isComplete && voice.botSpeaking;
  const pendingAnswer: PendingTranscriptAnswer | null =
    pendingTextAnswer ??
    (voice.submitting && input.trim().length >= 2
      ? { text: input.trim(), inputMode: "voice" }
      : null);
  const interviewerStatus = isPaused
    ? "面试已暂停"
    : room.isComplete
    ? room.timeExpired
      ? "面试时间已到"
      : "本轮问题已经全部完成"
    : voice.status === "connecting"
      ? "正在连接实时语音"
      : voice.botSpeaking
        ? "正在向你提问"
        : voice.submitting || room.sending
          ? "正在整理下一条问题"
          : voice.userSpeaking
            ? "正在聆听你的回答"
            : voice.connected
              ? "实时语音已连接"
              : "已准备就绪";

  return (
    <>
      <div
        className={`interview-room-page rise-in ${isPaused ? "paused" : ""}`}
      >
        <div
          className="room-active-content"
          inert={isPaused}
          aria-hidden={isPaused || undefined}
        >
          <header className="room-topbar">
          <div className="room-topbar-brand">
            <span className="room-brand-wave" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <i key={index} />
              ))}
            </span>
            <strong>AI Interview</strong>
            <span className="room-topbar-divider" />
            <button
              type="button"
              className="room-back-button"
              onClick={() => router.push("/history")}
              disabled={voice.pendingRetry}
              aria-label="返回练习记录"
              title={
                voice.pendingRetry
                  ? "请先重试上一轮回答"
                  : "返回练习记录"
              }
            >
              <ArrowLeft size={18} />
            </button>
          </div>

          <div className="room-topbar-context">
            <h1>{session.title}</h1>
            <span aria-hidden="true" />
            <p>{modeLabel(session.mode)}</p>
            <span aria-hidden="true" />
            <p>
              第 {room.questionNumber} / {session.questionCount} 题
            </p>
          </div>

          <div className="room-topbar-status">
            <span className="room-online">
              <i />
              {isPaused ? "面试已暂停" : "AI 面试官在线"}
            </span>
            <span>
              <Clock3 size={16} />
              {formatDuration(room.elapsed)}
            </span>
            <button
              type="button"
              className="room-pause-interview-button"
              onClick={() => void toggleInterviewPause()}
              disabled={
                room.pauseUpdating ||
                room.sending ||
                room.finishing ||
                voice.status === "connecting"
              }
              aria-label={isPaused ? "继续面试" : "暂停面试"}
            >
              {isPaused ? <Play size={16} /> : <Pause size={16} />}
              <span>{isPaused ? "继续面试" : "暂停面试"}</span>
            </button>
            <button
              type="button"
              onClick={requestFinish}
              disabled={
                room.sending ||
                room.finishing ||
                voice.status === "connecting" ||
                voice.pendingRetry
              }
              aria-label="退出面试间"
              title="退出面试间并生成报告"
            >
              <LogOut size={18} />
            </button>
          </div>
          </header>

          <div className="room-layout">
          <section className="room-stage">
            <div
              className={`interviewer-presence ${
                showVoiceWaveform ? "waveform-visible" : ""
              }`}
            >
              <div className="interviewer-orb-wrap" aria-hidden="true">
                <InterviewerOrb
                  getAudioLevel={voice.getAudioLevel}
                  userSpeaking={voice.userSpeaking}
                  botSpeaking={voice.botSpeaking}
                  paused={isPaused}
                />
              </div>
              <div className="interviewer-presence-copy">
                <strong>AI 面试官</strong>
                <span>
                  <i
                    className={
                      voice.userSpeaking ||
                      voice.botSpeaking ||
                      voice.submitting ||
                      room.sending
                        ? "active"
                        : ""
                    }
                  />
                  {interviewerStatus}
                </span>
                <button
                  type="button"
                  className="room-waveform-toggle"
                  onClick={() =>
                    setShowVoiceWaveform((current) => !current)
                  }
                  aria-label={
                    showVoiceWaveform
                      ? "隐藏麦克风声波"
                      : "显示麦克风声波"
                  }
                  aria-pressed={showVoiceWaveform}
                  aria-controls="room-voice-waveform"
                  title={
                    showVoiceWaveform
                      ? "隐藏麦克风声波"
                      : "显示麦克风声波"
                  }
                >
                  <AudioLines size={13} />
                </button>
              </div>
              {showVoiceWaveform && (
                <div
                  id="room-voice-waveform"
                  className={`room-waveform ${
                    voice.userSpeaking ||
                    voice.botSpeaking ||
                    voice.submitting ||
                    room.sending
                      ? "active"
                      : ""
                  }`}
                  aria-hidden="true"
                >
                  {Array.from({ length: 43 }).map((_, index) => (
                    <i
                      key={index}
                      style={{
                        animationDelay: `${-((index % 7) * 0.11)}s`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            <article
              className={`room-question-card ${
                room.isComplete ? "complete" : ""
              }`}
            >
              <div className="room-question-kicker">
                {room.isComplete
                  ? "INTERVIEW COMPLETE"
                  : voice.botSpeaking
                    ? "INTERVIEWER SPEAKING"
                    : latestInterviewerMessage?.isFollowUp
                      ? "FOLLOW-UP"
                      : `QUESTION ${String(room.questionNumber).padStart(2, "0")}`}
              </div>
              <h2>
                <InterviewerSpeechStream
                  text={interviewerSpeech}
                  streaming={interviewerSpeechStreaming}
                />
              </h2>
              <div className="room-question-meta">
                <AudioLines size={15} />
                {room.isComplete
                  ? "报告会基于已保存的回答完成评估"
                  : voice.botSpeaking
                    ? "正在同步面试官提问"
                    : "当前面试官提问"}
                {latestInterviewerMessage?.isFollowUp && (
                  <span>面试官追问</span>
                )}
              </div>
            </article>

            <InterviewComposer
              input={input}
              sending={room.sending}
              isComplete={room.isComplete}
              timeExpired={room.timeExpired}
              voice={voice}
              onInputChange={setInput}
              onSend={() => void sendAnswer()}
              onRequestFinish={requestFinish}
            />
          </section>

          <InterviewSidebar
            session={session}
            messages={session.messages ?? []}
            progressPercent={room.progressPercent}
            questionNumber={room.questionNumber}
            elapsedSeconds={room.elapsed}
            timeExpired={room.timeExpired}
            sending={room.sending}
            pendingAnswer={pendingAnswer}
            finishing={room.finishing}
            voiceConnecting={voice.status === "connecting"}
            onRequestFinish={requestFinish}
          />
          </div>
        </div>

        {isPaused && (
          <div
            className="room-paused-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="面试已暂停"
          >
            <div className="room-paused-card">
              <span className="room-paused-icon">
                <Pause size={24} />
              </span>
              <small>INTERVIEW PAUSED</small>
              <h2>面试已暂停</h2>
              <p>麦克风和当前回答录入已暂停，面试时间已冻结。</p>
              <div>
                <span>
                  <MicOff size={15} /> 麦克风已关闭
                </span>
                <span>
                  <Clock3 size={15} /> 计时已冻结
                </span>
              </div>
              <Button
                onClick={() => void toggleInterviewPause()}
                disabled={room.pauseUpdating}
              >
                <Play size={17} />
                {room.pauseUpdating ? "正在恢复……" : "继续面试"}
              </Button>
              <small>恢复后麦克风会重新开启，并从当前剩余时间继续。</small>
            </div>
          </div>
        )}
      </div>

      <FinishInterviewDialog
        open={finishConfirm}
        finishing={room.finishing}
        sending={room.sending}
        voiceConnecting={voice.status === "connecting"}
        pendingRetry={voice.pendingRetry}
        onOpenChange={setFinishConfirm}
        onConfirm={() => void finishInterview()}
      />
    </>
  );
}
