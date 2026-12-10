"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock3,
  Lightbulb,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  TriangleAlert,
  UserRound,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import type { InterviewSession } from "@/contracts";
import { api, ApiClientError } from "@/lib/api";
import {
  downsampleTo16k,
  encodePcmWav,
  mergeAudioChunks,
} from "@/lib/audio-wav";
import {
  choosePreferredMicrophone,
  type AudioInputDevice,
} from "@/lib/microphone";
import { isImeComposing } from "@/lib/keyboard";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
} from "@/lib/pending-answer";
import { formatDuration } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AudioCaptureSession {
  stream: MediaStream;
  context: AudioContext;
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  processor: ScriptProcessorNode;
  silentGain: GainNode;
  chunks: Float32Array[];
  sampleRate: number;
  startedAt: number;
}

const SPEECH_LANGUAGE =
  process.env.NEXT_PUBLIC_SPEECH_LANGUAGE || "zh-CN";
const MAX_ANSWER_LENGTH = 5000;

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

export default function InterviewRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishConfirm, setFinishConfirm] = useState(false);
  const [listening, setListening] = useState(false);
  const [startingRecording, setStartingRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechErrorCode, setSpeechErrorCode] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [audioPeak, setAudioPeak] = useState(0);
  const [micLabel, setMicLabel] = useState("");
  const [microphones, setMicrophones] = useState<AudioInputDevice[]>([]);
  const [selectedMicrophoneId, setSelectedMicrophoneId] = useState("");
  const [lastTranscriptionMs, setLastTranscriptionMs] = useState<number | null>(
    null,
  );
  const [elapsed, setElapsed] = useState(0);
  const audioCaptureRef = useRef<AudioCaptureSession | null>(null);
  const recordingTokenRef = useRef(0);
  const recordingStartingRef = useRef(false);
  const audioFrameRef = useRef<number | null>(null);
  const audioPeakRef = useRef(0);
  const recordingTimerRef = useRef<number | null>(null);
  const answerInputRef = useRef("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    answerInputRef.current = input;
  }, [input]);

  useEffect(() => {
    return () => {
      recordingTokenRef.current += 1;
      if (recordingTimerRef.current !== null) {
        window.clearTimeout(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      releaseAudioCapture();
      if (typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  function detachAudioCapture() {
    if (audioFrameRef.current !== null) {
      window.cancelAnimationFrame(audioFrameRef.current);
      audioFrameRef.current = null;
    }
    if (recordingTimerRef.current !== null) {
      window.clearTimeout(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const capture = audioCaptureRef.current;
    audioCaptureRef.current = null;
    if (!capture) {
      return null;
    }
    capture.processor.onaudioprocess = null;
    capture.source.disconnect();
    capture.processor.disconnect();
    capture.silentGain.disconnect();
    for (const track of capture.stream.getTracks()) {
      track.stop();
    }
    void capture.context.close();
    return capture;
  }

  function releaseAudioCapture() {
    detachAudioCapture();
    setAudioLevel(0);
  }

  async function refreshMicrophones(selectDefault = false) {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices
      .filter((device) => device.kind === "audioinput")
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `麦克风 ${index + 1}`,
      }));
    setMicrophones(inputs);
    const hasLabels = inputs.some(
      (device) => !device.label.startsWith("麦克风 "),
    );
    if (selectDefault || hasLabels) {
      const preferred = choosePreferredMicrophone(inputs);
      if (preferred) {
        setSelectedMicrophoneId((current) =>
          selectDefault || !current ? preferred.deviceId : current,
        );
      }
    }
    return inputs;
  }

  useEffect(() => {
    void refreshMicrophones();
    const handleDeviceChange = () => {
      void refreshMicrophones();
    };
    navigator.mediaDevices?.addEventListener?.(
      "devicechange",
      handleDeviceChange,
    );
    return () => {
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        handleDeviceChange,
      );
    };
  }, []);

  useEffect(() => {
    api
      .interview(id)
      .then((data) => {
        if (data.status === "completed") {
          router.replace(`/report/${id}`);
          return;
        }
        setSession(data);
        setElapsed(
          Math.max(
            0,
            Math.floor((Date.now() - Date.parse(data.startedAt)) / 1000),
          ),
        );
      })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [id, router]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (session?.status === "in_progress") {
        setElapsed(
          Math.max(
            0,
            Math.floor((Date.now() - Date.parse(session.startedAt)) / 1000),
          ),
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.startedAt, session?.status]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) {
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    }
  }, [session?.messages?.length, sending]);

  async function startRecording() {
    if (listening || transcribing || recordingStartingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      const message = "当前浏览器不支持录音，请使用最新版 Edge 或 Chrome。";
      setSpeechError(message);
      setSpeechErrorCode("unsupported");
      toast.error(message);
      return;
    }
    releaseAudioCapture();
    const token = recordingTokenRef.current + 1;
    recordingTokenRef.current = token;
    setSpeechError(null);
    setSpeechErrorCode(null);
    setLastTranscriptionMs(null);
    setAudioLevel(0);
    setAudioPeak(0);
    setMicLabel("");
    audioPeakRef.current = 0;
    recordingStartingRef.current = true;
    setStartingRecording(true);
    let openedStream: MediaStream | null = null;
    let openedContext: AudioContext | null = null;
    try {
      let targetMicrophoneId = selectedMicrophoneId;
      if (!targetMicrophoneId) {
        const permissionStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        for (const track of permissionStream.getTracks()) track.stop();
        const inputs = await refreshMicrophones(true);
        if (token !== recordingTokenRef.current) return;
        targetMicrophoneId =
          choosePreferredMicrophone(inputs)?.deviceId ?? "";
        if (targetMicrophoneId) {
          setSelectedMicrophoneId(targetMicrophoneId);
        }
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(targetMicrophoneId
            ? { deviceId: { exact: targetMicrophoneId } }
            : {}),
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      openedStream = stream;
      if (token !== recordingTokenRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      const context = new AudioContext({ latencyHint: "interactive" });
      openedContext = context;
      await context.resume();
      if (token !== recordingTokenRef.current) {
        for (const track of stream.getTracks()) track.stop();
        await context.close();
        openedStream = null;
        openedContext = null;
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.75;
      const processor = context.createScriptProcessor(4096, 1, 1);
      const silentGain = context.createGain();
      silentGain.gain.value = 0;
      const capture: AudioCaptureSession = {
        stream,
        context,
        source,
        analyser,
        processor,
        silentGain,
        chunks: [],
        sampleRate: context.sampleRate,
        startedAt: Date.now(),
      };
      source.connect(analyser);
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(context.destination);
      processor.onaudioprocess = (event) => {
        capture.chunks.push(
          new Float32Array(event.inputBuffer.getChannelData(0)),
        );
      };
      audioCaptureRef.current = capture;
      openedStream = null;
      openedContext = null;
      setListening(true);

      const label = stream.getAudioTracks()[0]?.label ?? "";
      setMicLabel(label || "系统默认输入设备");
      const deviceId =
        stream.getAudioTracks()[0]?.getSettings().deviceId ?? "";
      if (deviceId) setSelectedMicrophoneId(deviceId);
      void refreshMicrophones().catch(() => {
        // Device labels are optional; recording can continue without them.
      });

      const samples = new Uint8Array(analyser.fftSize);
      let lastUpdate = 0;
      const sampleMeter = (time: number) => {
        if (audioCaptureRef.current !== capture) return;
        if (time - lastUpdate >= 80) {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          let peak = 0;
          for (const value of samples) {
            const delta = Math.abs(value - 128) / 128;
            sum += delta * delta;
            peak = Math.max(peak, delta);
          }
          const rms = Math.sqrt(sum / samples.length);
          const level = Math.min(100, Math.round(rms * 420));
          const peakLevel = Math.min(100, Math.round(peak * 100));
          audioPeakRef.current = Math.max(
            audioPeakRef.current,
            peakLevel,
          );
          setAudioLevel(level);
          setAudioPeak(audioPeakRef.current);
          lastUpdate = time;
        }
        audioFrameRef.current = window.requestAnimationFrame(sampleMeter);
      };
      audioFrameRef.current = window.requestAnimationFrame(sampleMeter);
      recordingTimerRef.current = window.setTimeout(() => {
        recordingTimerRef.current = null;
        void finishRecording();
      }, 55_000);
    } catch (error) {
      for (const track of openedStream?.getTracks() ?? []) {
        track.stop();
      }
      if (openedContext) void openedContext.close();
      releaseAudioCapture();
      setListening(false);
      const denied =
        error instanceof DOMException &&
        ["NotAllowedError", "PermissionDeniedError"].includes(error.name);
      const message = denied
        ? "麦克风权限被拒绝，请在浏览器地址栏允许麦克风后重试。"
        : "无法打开麦克风，请检查设备是否被占用。";
      setSpeechError(message);
      setSpeechErrorCode(denied ? "not-allowed" : "audio-capture");
      toast.error(message);
    } finally {
      recordingStartingRef.current = false;
      setStartingRecording(false);
    }
  }

  async function finishRecording() {
    const capture = audioCaptureRef.current;
    if (!capture) return;
    const token = recordingTokenRef.current + 1;
    recordingTokenRef.current = token;
    setListening(false);
    const detached = detachAudioCapture();
    setAudioLevel(0);
    if (!detached) return;

    const durationMs = Date.now() - detached.startedAt;
    if (audioPeakRef.current < 5 || durationMs < 500) {
      const message =
        "没有检测到有效声音，请靠近麦克风后重新录一句回答。";
      setSpeechError(message);
      setSpeechErrorCode("silent-input");
      toast.error(message);
      return;
    }
    if (detached.chunks.length === 0) {
      const message = "没有采集到音频数据，请重新录音。";
      setSpeechError(message);
      setSpeechErrorCode("empty-audio");
      toast.error(message);
      return;
    }

    setTranscribing(true);
    try {
      const samples = downsampleTo16k(
        mergeAudioChunks(detached.chunks),
        detached.sampleRate,
      );
      const wav = encodePcmWav(samples, 16_000);
      const result = await api.transcribeSpeech(wav);
      if (token !== recordingTokenRef.current) return;
      const prefix = answerInputRef.current.trimEnd();
      const merged = [prefix, result.text].filter(Boolean).join(
        prefix ? " " : "",
      );
      const limited = merged.slice(0, MAX_ANSWER_LENGTH);
      answerInputRef.current = limited;
      setInput(limited);
      if (merged.length > MAX_ANSWER_LENGTH) {
        toast.warning("回答超过 5000 字，已保留前 5000 字。");
      }
      setUsedVoice(true);
      setLastTranscriptionMs(result.durationMs);
      toast.success("阿里云语音识别完成");
    } catch (error) {
      if (token !== recordingTokenRef.current) return;
      const message =
        error instanceof Error ? error.message : "语音识别失败";
      setSpeechError(message);
      setSpeechErrorCode(
        error instanceof ApiClientError ? error.code : "speech-failed",
      );
      toast.error(message);
    } finally {
      if (token === recordingTokenRef.current) {
        setTranscribing(false);
      }
    }
  }

  function cancelRecording() {
    recordingTokenRef.current += 1;
    recordingStartingRef.current = false;
    setStartingRecording(false);
    releaseAudioCapture();
    setListening(false);
    setTranscribing(false);
  }

  function openSpeechSettings() {
    window.location.href = "/settings#speech";
  }

  async function sendAnswer() {
    if (
      !session ||
      !input.trim() ||
      sending ||
      recordingStartingRef.current ||
      startingRecording ||
      transcribing
    )
      return;
    const deadlineReached =
      Date.now() >=
      Date.parse(session.startedAt) + session.durationMinutes * 60_000;
    if (deadlineReached) {
      toast.error("本次面试时间已到，请先生成能力报告");
      return;
    }
    const content = input.trim();
    cancelRecording();
    const clientMessageId = getOrCreatePendingAnswerId(
      window.sessionStorage,
      session.id,
      () => crypto.randomUUID(),
    );
    setSending(true);
    try {
      const result = await api.answer(session.id, {
        content,
        inputMode: usedVoice ? "voice" : "text",
        clientMessageId,
      });
      setSession((current) =>
        current
          ? {
              ...current,
              currentQuestionIndex: result.currentQuestionIndex,
              currentQuestion: result.nextQuestion,
              messages: [
                ...(current.messages ?? []),
                result.candidateMessage,
                result.interviewerMessage,
              ],
            }
          : current,
      );
      setInput("");
      setUsedVoice(false);
      clearPendingAnswerId(window.sessionStorage, session.id);
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        ["SESSION_BUSY", "SESSION_VERSION_CONFLICT"].includes(error.code)
      ) {
        await new Promise((resolve) => window.setTimeout(resolve, 900));
        try {
          const refreshed = await api.interview(session.id);
          setSession(refreshed);
          const applied = refreshed.messages?.some(
            (message) =>
              message.role === "candidate" &&
              message.clientMessageId === clientMessageId,
          );
          if (applied) {
            setInput("");
            setUsedVoice(false);
            clearPendingAnswerId(window.sessionStorage, session.id);
          }
        } catch {
          // The original actionable error below is more useful than a recovery failure.
        }
      }
      toast.error(error instanceof Error ? error.message : "回答提交失败");
    } finally {
      setSending(false);
    }
  }

  async function finishInterview() {
    if (
      !session ||
      finishing ||
      sending ||
      recordingStartingRef.current ||
      startingRecording
    )
      return;
    cancelRecording();
    setFinishing(true);
    try {
      await api.finish(session.id);
      router.push(`/report/${session.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "报告生成失败");
      setFinishing(false);
      setFinishConfirm(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !isImeComposing(event)
    ) {
      event.preventDefault();
      void sendAnswer();
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="page-container py-20">
          <div className="panel empty-state">
            <p>正在连接面试间……</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!session) {
    return (
      <AppShell>
        <div className="page-container py-20">
          <div className="panel empty-state">
            <div>
              <h3>无法加载这场面试</h3>
              <p>会话可能已删除，或者链接不完整。</p>
              <Button className="mt-5" onClick={() => router.push("/history")}>
                返回练习记录
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const timeExpired =
    session.status === "in_progress" &&
    elapsed >= session.durationMinutes * 60;
  const isComplete =
    session.currentQuestionIndex >= session.questionCount ||
    !session.currentQuestion ||
    timeExpired;
  const progress =
    Math.min(1, session.currentQuestionIndex / session.questionCount) * 100;

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="chat-shell">
          <section className="panel chat-main">
            <header className="chat-topbar">
              <div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 mr-2 inline-flex align-middle"
                  onClick={() => router.push("/history")}
                  aria-label="返回练习记录"
                >
                  <ArrowLeft size={17} />
                </Button>
                <div className="inline-block align-middle">
                  <h1>{session.title}</h1>
                  <p>
                    {session.roleName} ·{" "}
                    {session.difficulty === "junior"
                      ? "基础"
                      : session.difficulty === "mid"
                        ? "进阶"
                        : "挑战"}{" "}
                    · AI 面试官
                  </p>
                </div>
              </div>
              <div className="chip-row">
                <Badge>
                  <Clock3 size={12} />
                  {formatDuration(elapsed)}
                </Badge>
                <Badge tone="accent">
                  {Math.round(progress)}% 完成
                </Badge>
                {timeExpired && <Badge tone="signal">时间已到</Badge>}
              </div>
            </header>

            <div
              className="chat-scroll"
              ref={scrollRef}
              aria-live="polite"
            >
              {(session.messages ?? []).map((message) => (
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
                  <Button onClick={() => setFinishConfirm(true)}>
                    生成能力报告
                  </Button>
                </div>
              ) : (
                <>
                  <div className="composer-box">
                    <textarea
                      maxLength={MAX_ANSWER_LENGTH}
                      aria-label="面试回答"
                      value={input}
                      onChange={(event) => {
                        answerInputRef.current = event.target.value;
                        setInput(event.target.value);
                        if (!listening) setUsedVoice(false);
                      }}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        listening
                          ? "正在录音，说完后点击麦克风停止并识别"
                          : startingRecording
                            ? "正在打开麦克风……"
                          : transcribing
                            ? "正在上传阿里云识别，请稍候……"
                            : "输入你的回答，或点击麦克风录一段话。"
                      }
                      disabled={sending}
                    />
                    <div className="composer-tools">
                      <button
                        type="button"
                        className={`icon-button ${
                          listening ? "recording" : ""
                        }`}
                        onClick={
                          listening
                            ? () => void finishRecording()
                            : () => void startRecording()
                        }
                        disabled={startingRecording || transcribing}
                        title={listening ? "停止并识别" : "开始录音"}
                        aria-label={
                          listening ? "停止录音并识别" : "开始录音"
                        }
                      >
                        {startingRecording || transcribing ? (
                          <span className="spinner" />
                        ) : listening ? (
                          <MicOff size={17} />
                        ) : (
                          <Mic size={17} />
                        )}
                      </button>
                      <Button
                        size="icon"
                        onClick={sendAnswer}
                        disabled={
                          sending ||
                          startingRecording ||
                          transcribing ||
                          input.trim().length < 2
                        }
                        aria-label="发送回答"
                      >
                        {sending ? <span className="spinner" /> : <Send size={17} />}
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
                    {microphones.length > 0 && (
                      <select
                        className="h-8 max-w-[230px] rounded-lg border border-[var(--line)] bg-white px-2 text-[10px] text-[var(--ink-soft)]"
                        value={selectedMicrophoneId}
                        disabled={listening || transcribing}
                        onChange={(event) => {
                          setSelectedMicrophoneId(event.target.value);
                          setSpeechError(null);
                          setSpeechErrorCode(null);
                        }}
                        aria-label="麦克风输入设备"
                      >
                        {microphones.map((device) => (
                          <option value={device.deviceId} key={device.deviceId}>
                            {device.label}
                          </option>
                        ))}
                      </select>
                    )}
                    <span className="text-[10px] text-[var(--muted)]">
                      点一次开始录音，再点一次上传识别；单次最长 55 秒
                    </span>
                  </div>
                  {speechError && (
                    <div
                      className="mt-3 flex flex-col gap-2 rounded-xl border border-[rgba(181,73,63,0.18)] bg-[var(--danger-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--danger)] sm:flex-row sm:items-center sm:justify-between"
                      role="alert"
                    >
                      <span className="flex items-start gap-2">
                        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
                        <span>
                          {speechError}
                          {speechErrorCode &&
                            `（${speechErrorCode}）`}
                        </span>
                      </span>
                      {[
                        "SPEECH_NOT_CONFIGURED",
                        "SPEECH_AUTH_FAILED",
                      ].includes(speechErrorCode ?? "") && (
                        <Button
                          variant="secondary"
                          className="min-h-8 shrink-0 px-3 py-0"
                          onClick={openSpeechSettings}
                        >
                          配置阿里云语音
                        </Button>
                      )}
                    </div>
                  )}
                  {listening && (
                    <div
                      className="mt-3 rounded-xl border border-[var(--line)] bg-white/65 px-3 py-2 text-[11px] text-[var(--ink-soft)]"
                      role="status"
                      aria-live="polite"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          正在录音，请直接说出你的回答…
                        </span>
                        <span>
                          {audioPeak >= 5
                            ? `已采集到声音 · 峰值 ${audioPeak}%`
                            : "尚未检测到有效声音"}
                        </span>
                      </div>
                      <div className="progress-track mt-2">
                        <div style={{ width: `${audioLevel}%` }} />
                      </div>
                      <div className="mt-1 flex justify-between text-[10px] text-[var(--muted)]">
                        <span>实时音量 {audioLevel}%</span>
                        <span>{micLabel || "正在读取输入设备"}</span>
                      </div>
                    </div>
                  )}
                  {transcribing && (
                    <div
                      className="mt-3 rounded-xl border border-[rgba(20,107,79,0.12)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--accent-ink)]"
                      role="status"
                      aria-live="polite"
                    >
                      正在上传阿里云一句话识别，通常需要 1–3 秒……
                    </div>
                  )}
                  {!listening &&
                    !transcribing &&
                    !speechError &&
                    lastTranscriptionMs !== null && (
                    <div
                      className="mt-3 rounded-xl border border-[rgba(20,107,79,0.12)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] text-[var(--accent-ink)]"
                      role="status"
                    >
                      阿里云识别完成，音频时长{" "}
                      {(lastTranscriptionMs / 1000).toFixed(1)} 秒
                    </div>
                  )}
                  <div className="mt-2 flex justify-between px-1 text-[10px] text-[var(--muted)]">
                    <span>Enter 发送 · Shift + Enter 换行</span>
                    <span>
                      {input.length}/{MAX_ANSWER_LENGTH}
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          <aside className="chat-aside">
            <section className="panel aside-card">
              <div className="flex items-center justify-between">
                <h3>
                  <Sparkles size={14} className="text-[var(--accent)]" />
                  面试进度
                </h3>
                <span className="font-display text-lg font-bold">
                  {session.currentQuestionIndex + (isComplete ? 0 : 1)}/
                  {session.questionCount}
                </span>
              </div>
              <div className="progress-track">
                <div style={{ width: `${progress}%` }} />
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
                onClick={() => setFinishConfirm(true)}
                disabled={sending || finishing || startingRecording}
              >
                结束并生成报告
              </Button>
            </section>
          </aside>
        </div>
      </div>

      <Dialog.Root open={finishConfirm} onOpenChange={setFinishConfirm}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
          <Dialog.Content
            className="panel fixed left-1/2 top-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 bg-[var(--surface)] p-6 shadow-2xl focus:outline-none"
            aria-describedby="finish-dialog-description"
          >
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--signal-soft)] text-[var(--signal)]">
              <CheckCircle2 size={20} />
            </div>
            <Dialog.Title className="mt-4 font-display text-2xl font-bold">
              结束这次面试？
            </Dialog.Title>
            <Dialog.Description
              id="finish-dialog-description"
              className="mt-2 text-sm leading-6 text-[var(--muted)]"
            >
              结束后不能继续回答，但会保存当前对话并生成能力报告。
            </Dialog.Description>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary" disabled={finishing}>
                  继续作答
                </Button>
              </Dialog.Close>
              <Button
                onClick={finishInterview}
                disabled={finishing || sending || startingRecording}
              >
                {finishing && <span className="spinner" />}
                {finishing ? "正在分析" : "确认生成报告"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AppShell>
  );
}
