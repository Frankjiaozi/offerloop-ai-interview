"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PipecatClient,
  type RTVIMessage,
  type TranscriptData,
} from "@pipecat-ai/client-js";
import { SmallWebRTCTransport } from "@pipecat-ai/small-webrtc-transport";
import { toast } from "sonner";
import type { RealtimeVoiceSession } from "@/contracts/speech";
import { ApiClientError } from "@/lib/api/client";
import { speechApi } from "@/lib/api/speech";
import {
  applyVoiceTranscriptResult,
  buildVoicePauseInterviewMessage,
  buildVoiceSpeakMessage,
  createEmptyVoiceTranscriptAccumulator,
  clearStoredVoiceSession,
  isOversizedVoiceUserTurnMessage,
  noteVoiceTranscriptBoundary,
  parseRealtimeVoicePlaybackEvent,
  parseVoiceUserTurnMessage,
  readRealtimeVoiceError,
  readStoredVoiceSession,
  VOICE_SPEAK_MESSAGE,
  writeStoredVoiceSession,
  type RealtimeVoiceSpeakInput,
  type VoiceTranscriptAccumulator,
} from "@/lib/realtime-voice";

export type RealtimeVoiceStatus =
  | "disconnected"
  | "connecting"
  | "connected";

export interface VoiceDeviceOption {
  deviceId: string;
  label: string;
}

export interface VoiceSessionConflict {
  sessionId: string;
  expiresAt: string;
}

export interface RealtimeInterviewVoiceController {
  status: RealtimeVoiceStatus;
  connected: boolean;
  microphoneMuted: boolean;
  botSpeaking: boolean;
  userSpeaking: boolean;
  submitting: boolean;
  interimTranscript: string;
  speechError: string | null;
  sessionConflict: VoiceSessionConflict | null;
  pendingRetry: boolean;
  awaitingResubmit: boolean;
  microphones: VoiceDeviceOption[];
  speakers: VoiceDeviceOption[];
  selectedMicrophoneId: string;
  selectedSpeakerId: string;
  connect: () => Promise<void>;
  startAnswer: () => Promise<void>;
  disconnect: () => Promise<void>;
  replaceConflictSession: () => Promise<void>;
  retryFailedTurn: () => void;
  setMicrophone: (deviceId: string) => void;
  setSpeaker: (deviceId: string) => void;
  clearSpeechError: () => void;
  speak: (input: RealtimeVoiceSpeakInput) => boolean;
  finishAnswer: (draft: string) => void;
  pauseInterview: () => void;
  resumeInterview: () => void;
  toggleMicrophone: () => void;
  /** 0~1 的实时音量（用户麦克风与面试官播报取较大者），供视觉动效逐帧读取。 */
  getAudioLevel: () => number;
}

export interface VoiceTurnSubmissionResult {
  speak: RealtimeVoiceSpeakInput | null;
  retryable: boolean;
  editable?: boolean;
  errorMessage: string | null;
}

const REALTIME_VOICE_INPUT_MODE = "manual" as const;

interface UseRealtimeInterviewVoiceOptions {
  interviewId: string;
  initialAssistantMessage: {
    id: string;
    text: string;
  } | null;
  onFinalTranscript: (
    text: string,
    turnId: string,
  ) => Promise<VoiceTurnSubmissionResult>;
  onVoiceTranscript?: (
    previousTranscript: string,
    nextTranscript: string,
  ) => void;
  onAnswerAccepted?: () => void;
}

function toDeviceOptions(devices: MediaDeviceInfo[]): VoiceDeviceOption[] {
  return devices.map((device, index) => ({
    deviceId: device.deviceId,
    label:
      device.label ||
      (device.kind === "audioinput"
        ? `麦克风 ${index + 1}`
        : `扬声器 ${index + 1}`),
  }));
}

function selectedDeviceId(
  device: MediaDeviceInfo | Record<string, never>,
) {
  return "deviceId" in device ? device.deviceId : "";
}

function activeSessionConflict(error: ApiClientError) {
  if (error.code !== "VOICE_SESSION_ACTIVE") return null;
  const details = error.details;
  if (!details || typeof details !== "object") return null;
  const sessionId = "sessionId" in details ? details.sessionId : null;
  const expiresAt = "expiresAt" in details ? details.expiresAt : null;
  if (
    typeof sessionId !== "string" ||
    typeof expiresAt !== "string" ||
    Date.parse(expiresAt) <= Date.now()
  ) {
    return null;
  }
  return { sessionId, expiresAt };
}

export function useRealtimeInterviewVoice({
  interviewId,
  initialAssistantMessage,
  onFinalTranscript,
  onVoiceTranscript,
  onAnswerAccepted,
}: UseRealtimeInterviewVoiceOptions): RealtimeInterviewVoiceController {
  const [status, setStatus] = useState<RealtimeVoiceStatus>("disconnected");
  const [microphoneMuted, setMicrophoneMuted] = useState(true);
  const [botSpeaking, setBotSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState(false);
  const [awaitingResubmit, setAwaitingResubmit] = useState(false);
  const [sessionConflict, setSessionConflict] =
    useState<VoiceSessionConflict | null>(null);
  const [microphones, setMicrophones] = useState<VoiceDeviceOption[]>([]);
  const [speakers, setSpeakers] = useState<VoiceDeviceOption[]>([]);
  const [selectedMicrophoneId, setSelectedMicrophoneId] = useState("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState("");

  const clientRef = useRef<PipecatClient | null>(null);
  const sessionRef = useRef<RealtimeVoiceSession | null>(null);
  const conflictRef = useRef<VoiceSessionConflict | null>(null);
  const connectingRef = useRef(false);
  const connectionGenerationRef = useRef(0);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const onVoiceTranscriptRef = useRef(onVoiceTranscript);
  const onAnswerAcceptedRef = useRef(onAnswerAccepted);
  const initialAssistantMessageRef = useRef(initialAssistantMessage);
  const initialAssistantSpokenRef = useRef(false);
  const turnGenerationRef = useRef(0);
  const settledTurnIdsRef = useRef(new Set<string>());
  const pendingTurnRef = useRef<{
    text: string;
    turnId: string;
  } | null>(null);
  const editableFailedTurnRef = useRef<{
    text: string;
    turnId: string;
  } | null>(null);
  const currentUtteranceIdRef = useRef<string | null>(null);
  const submissionChainRef = useRef<Promise<void>>(Promise.resolve());
  const userAudioLevelRef = useRef(0);
  const botAudioLevelRef = useRef(0);
  const userSpeakingRef = useRef(false);
  const interimTranscriptRef = useRef("");
  const interviewPausedRef = useRef(false);
  const needsInterviewResumeSyncRef = useRef(false);
  const microphoneMutedRef = useRef(true);
  const manualRecordingRef = useRef(false);
  const voiceTranscriptRef = useRef("");
  const voiceTranscriptAccumulatorRef =
    useRef<VoiceTranscriptAccumulator>(
      createEmptyVoiceTranscriptAccumulator(),
    );

  const getAudioLevel = useCallback(
    () => Math.max(userAudioLevelRef.current, botAudioLevelRef.current * 0.9),
    [],
  );

  const resetAudioLevels = useCallback(() => {
    userAudioLevelRef.current = 0;
    botAudioLevelRef.current = 0;
    userSpeakingRef.current = false;
    interimTranscriptRef.current = "";
  }, []);

  const resetVoiceTranscript = useCallback(() => {
    voiceTranscriptAccumulatorRef.current =
      createEmptyVoiceTranscriptAccumulator();
    voiceTranscriptRef.current = "";
    interimTranscriptRef.current = "";
  }, []);

  const toAudioLevel = useCallback((value: number) => {
    if (!Number.isFinite(value)) return 0;
    return Math.min(1, Math.max(0, value));
  }, []);

  const sendInterviewPause = useCallback((paused: boolean) => {
    const client = clientRef.current;
    if (!client?.connected) return;
    const message = buildVoicePauseInterviewMessage(paused);
    client.sendClientMessage(message.type, message.data);
  }, []);

  const pauseInterview = useCallback(() => {
    if (interviewPausedRef.current) return;
    interviewPausedRef.current = true;
    manualRecordingRef.current = false;
    microphoneMutedRef.current = true;
    setMicrophoneMuted(true);
    clientRef.current?.enableMic(false);
    resetVoiceTranscript();
    setUserSpeaking(false);
    setBotSpeaking(false);
    userAudioLevelRef.current = 0;
    botAudioLevelRef.current = 0;
    sendInterviewPause(true);
  }, [resetVoiceTranscript, sendInterviewPause]);

  const resumeInterview = useCallback(() => {
    if (!interviewPausedRef.current) return;
    interviewPausedRef.current = false;
    const client = clientRef.current;
    if (client?.connected) {
      client.enableMic(false);
      sendInterviewPause(false);
    } else {
      needsInterviewResumeSyncRef.current = true;
    }
  }, [sendInterviewPause]);

  const toggleMicrophone = useCallback(() => {
    const client = clientRef.current;
    if (!client?.connected || interviewPausedRef.current) return;
    if (pendingTurnRef.current || editableFailedTurnRef.current) return;
    if (!microphoneMutedRef.current) {
      microphoneMutedRef.current = true;
      setMicrophoneMuted(true);
      client.enableMic(false);
      manualRecordingRef.current = false;
      setUserSpeaking(false);
      userAudioLevelRef.current = 0;
      return;
    }
    if (submitting) return;
    manualRecordingRef.current = true;
    setSpeechError(null);
    setInterimTranscript("");
    resetVoiceTranscript();
    setSubmitting(false);
    microphoneMutedRef.current = false;
    setMicrophoneMuted(false);
    client.enableMic(true);
  }, [resetVoiceTranscript, submitting]);

  const beginAnswerRecording = useCallback(() => {
    const client = clientRef.current;
    if (
      !client?.connected ||
      !microphoneMutedRef.current ||
      interviewPausedRef.current ||
      submitting
    ) {
      return;
    }

    toggleMicrophone();
    if (microphoneMutedRef.current) return;

  }, [submitting, toggleMicrophone]);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onVoiceTranscriptRef.current = onVoiceTranscript;
  }, [onVoiceTranscript]);

  useEffect(() => {
    onAnswerAcceptedRef.current = onAnswerAccepted;
  }, [onAnswerAccepted]);

  useEffect(() => {
    initialAssistantMessageRef.current = initialAssistantMessage;
  }, [initialAssistantMessage]);

  const refreshDevices = useCallback(async (client: PipecatClient) => {
    try {
      const [mics, availableSpeakers] = await Promise.all([
        client.getAllMics().catch(() => []),
        client.getAllSpeakers().catch(() => []),
      ]);
      if (clientRef.current !== client) return;
      setMicrophones(toDeviceOptions(mics));
      setSpeakers(toDeviceOptions(availableSpeakers));
      const micId = selectedDeviceId(client.selectedMic);
      const speakerId = selectedDeviceId(client.selectedSpeaker);
      if (micId) setSelectedMicrophoneId(micId);
      if (speakerId) setSelectedSpeakerId(speakerId);
    } catch {
      // Device lists are best-effort; connected audio can still work.
    }
  }, []);

  const sendSpeak = useCallback(
    (client: PipecatClient, input: RealtimeVoiceSpeakInput) => {
      const message = buildVoiceSpeakMessage(input);
      if (!message) {
        setSpeechError("面试官回复不符合实时播报契约，未发送语音。");
        return false;
      }
      if (clientRef.current !== client || !client.connected) return false;
      currentUtteranceIdRef.current = message.data.utteranceId;
      setBotSpeaking(true);
      client.sendClientMessage(VOICE_SPEAK_MESSAGE, message.data);
      return true;
    },
    [],
  );

  const queueUserTurn = useCallback(
    (text: string, turnId: string) => {
      const client = clientRef.current;
      if (!client || !client.connected) return;
      if (settledTurnIdsRef.current.has(turnId)) return;
      if (
        pendingTurnRef.current &&
        pendingTurnRef.current.turnId !== turnId
      ) {
        const message =
          "上一轮回答尚未确认提交成功，请先重试提交，避免同一回答被保存两次。";
        setSpeechError(message);
        toast.error(message);
        return;
      }
      settledTurnIdsRef.current.add(turnId);
      interimTranscriptRef.current = "";
      setInterimTranscript("");

      const generation = turnGenerationRef.current;
      submissionChainRef.current = submissionChainRef.current.then(
        async () => {
          if (clientRef.current !== client || !client.connected) return;
          setSubmitting(true);
          setSpeechError(null);
          try {
            const result = await onFinalTranscriptRef.current(text, turnId);
            if (result.retryable) {
              settledTurnIdsRef.current.delete(turnId);
              pendingTurnRef.current = { text, turnId };
              editableFailedTurnRef.current = null;
              setAwaitingResubmit(false);
              setPendingRetry(true);
              const message =
                result.errorMessage ?? "回答提交失败，请使用同一回合重试。";
              setSpeechError(message);
              toast.error(message);
              return;
            }
            if (result.errorMessage) {
              if (result.editable) {
                settledTurnIdsRef.current.delete(turnId);
                editableFailedTurnRef.current = { text, turnId };
                setAwaitingResubmit(true);
                setPendingRetry(false);
              }
              setSpeechError(result.errorMessage);
              toast.error(result.errorMessage);
              return;
            }
            if (generation === turnGenerationRef.current) {
              onAnswerAcceptedRef.current?.();
              if (
                result.speak &&
                clientRef.current === client &&
                client.connected
              ) {
                sendSpeak(client, {
                  ...result.speak,
                  replyToTurnId: turnId,
                });
              }
            }
          } catch (error) {
            settledTurnIdsRef.current.delete(turnId);
            pendingTurnRef.current = { text, turnId };
            editableFailedTurnRef.current = null;
            setAwaitingResubmit(false);
            setPendingRetry(true);
            const message = readRealtimeVoiceError(
              error,
              "回答提交失败，请稍后再试。",
            );
            setSpeechError(message);
            toast.error(message);
          } finally {
            setSubmitting(false);
          }
        },
      );
    },
    [sendSpeak],
  );

  const retryFailedTurn = useCallback(() => {
    const pending = pendingTurnRef.current;
    const client = clientRef.current;
    if (!pending || !client || !client.connected) return;
    pendingTurnRef.current = null;
    setPendingRetry(false);
    setSpeechError(null);
    queueUserTurn(pending.text, pending.turnId);
  }, [queueUserTurn]);

  const handleServerMessage = useCallback(
    (data: unknown) => {
      const turn = parseVoiceUserTurnMessage(data);
      if (turn) {
        // manual 网关不应发送自动回合；这里保留防御，避免旧网关重复提交。
        return;
      }
      if (isOversizedVoiceUserTurnMessage(data)) {
        const message = "本次回答超过 5000 字符，未提交，请精简后重新回答。";
        setSpeechError(message);
        toast.error(message);
        return;
      }
      const playback = parseRealtimeVoicePlaybackEvent(data);
      if (!playback) return;
      if (playback.state === "started") {
        currentUtteranceIdRef.current = playback.utteranceId;
        setBotSpeaking(true);
        return;
      }
      if (currentUtteranceIdRef.current === playback.utteranceId) {
        currentUtteranceIdRef.current = null;
        setBotSpeaking(false);
      }
    },
    [],
  );

  const resolveSession = useCallback(async () => {
    const stored = readStoredVoiceSession(
      window.sessionStorage,
      interviewId,
    );
    if (stored?.inputMode === REALTIME_VOICE_INPUT_MODE) return stored;

    try {
      if (stored) {
        await speechApi.releaseRealtimeVoiceSession(stored.sessionId);
        clearStoredVoiceSession(window.sessionStorage, interviewId);
      }
      const created = await speechApi.createRealtimeVoiceSession({
        interviewId,
        inputMode: REALTIME_VOICE_INPUT_MODE,
      });
      if (created.inputMode !== REALTIME_VOICE_INPUT_MODE) {
        await speechApi
          .releaseRealtimeVoiceSession(created.sessionId)
          .catch(() => undefined);
        clearStoredVoiceSession(window.sessionStorage, interviewId);
        throw new ApiClientError(
          "VOICE_INPUT_MODE_UNSUPPORTED",
          "当前语音服务尚未支持手动输入模式，请先完成服务端与网关升级。",
          422,
        );
      }
      writeStoredVoiceSession(window.sessionStorage, created);
      return created;
    } catch (error) {
      if (error instanceof ApiClientError) {
        const conflict = activeSessionConflict(error);
        if (conflict) {
          conflictRef.current = conflict;
          setSessionConflict(conflict);
          setSpeechError(
            `该面试已有活跃语音会话，将在 ${new Date(conflict.expiresAt).toLocaleTimeString()} 到期。`,
          );
          return null;
        }
      }
      throw error;
    }
  }, [interviewId]);

  const startConnection = useCallback(async () => {
    if (clientRef.current || connectingRef.current) return;

    connectingRef.current = true;
    setStatus("connecting");
    setSpeechError(null);
    setInterimTranscript("");
    setBotSpeaking(false);
    setUserSpeaking(false);
    setSubmitting(false);
    resetAudioLevels();
    initialAssistantSpokenRef.current = false;
    settledTurnIdsRef.current = new Set();
    currentUtteranceIdRef.current = null;
    turnGenerationRef.current += 1;
    submissionChainRef.current = Promise.resolve();
    const generation = connectionGenerationRef.current + 1;
    connectionGenerationRef.current = generation;
    const isCurrent = () =>
      connectionGenerationRef.current === generation &&
      clientRef.current !== null;

    let session: RealtimeVoiceSession | null;
    try {
      session = await resolveSession();
    } catch (error) {
      const message = readRealtimeVoiceError(error, "无法创建实时语音会话。");
      if (isCurrent() || clientRef.current === null) {
        setSpeechError(message);
        setStatus("disconnected");
        toast.error(message);
      }
      connectingRef.current = false;
      return;
    }
    if (!session) {
      setStatus("disconnected");
      connectingRef.current = false;
      return;
    }
    if (connectionGenerationRef.current !== generation) {
      connectingRef.current = false;
      return;
    }
    sessionRef.current = session;

    const client = new PipecatClient({
      transport: new SmallWebRTCTransport(),
      enableMic: false,
      enableCam: false,
      connectionTimeoutMs: 30_000,
      callbacks: {
        onConnected: () => {
          if (!isCurrent()) return;
          client.enableMic(
            !interviewPausedRef.current && !microphoneMutedRef.current,
          );
          if (interviewPausedRef.current) {
            sendInterviewPause(true);
          } else if (needsInterviewResumeSyncRef.current) {
            needsInterviewResumeSyncRef.current = false;
            sendInterviewPause(false);
          }
          setStatus("connected");
          setSpeechError(null);
          const current = clientRef.current;
          if (current) void refreshDevices(current);
        },
        onDisconnected: () => {
          if (!isCurrent()) return;
          clientRef.current = null;
          userSpeakingRef.current = false;
          manualRecordingRef.current = false;
          resetVoiceTranscript();
          microphoneMutedRef.current = true;
          setMicrophoneMuted(true);
          setStatus("disconnected");
          setBotSpeaking(false);
          setUserSpeaking(false);
          setSubmitting(false);
          resetAudioLevels();
          setSpeechError(
            "实时语音连接已断开，原会话仍保留；在到期前重新连接即可继续。",
          );
        },
        onError: (message: RTVIMessage) => {
          if (!isCurrent()) return;
          setBotSpeaking(false);
          setSubmitting(false);
          manualRecordingRef.current = false;
          resetVoiceTranscript();
          microphoneMutedRef.current = true;
          setMicrophoneMuted(true);
          clientRef.current?.enableMic(false);
          setSpeechError(readRealtimeVoiceError(message));
        },
        onDeviceError: (error) => {
          if (!isCurrent()) return;
          setSpeechError(readRealtimeVoiceError(error, "无法打开音频设备。"));
        },
        onBotReady: () => {
          if (!isCurrent() || initialAssistantSpokenRef.current) return;
          const initial = initialAssistantMessageRef.current;
          const text = initial?.text.trim();
          if (!initial || !text) return;
          const current = clientRef.current;
          if (!current) return;
          initialAssistantSpokenRef.current = sendSpeak(current, {
            utteranceId: initial.id,
            text,
          });
        },
        onServerMessage: (data) => {
          if (!isCurrent()) return;
          handleServerMessage(data);
        },
        onUserTranscript: (data: TranscriptData) => {
          if (!isCurrent()) return;
          if (interviewPausedRef.current) return;
          if (microphoneMutedRef.current) return;
          const text = data.text.trim();
          const update = applyVoiceTranscriptResult(
            voiceTranscriptAccumulatorRef.current,
            text,
            Boolean(data.final),
          );
          voiceTranscriptAccumulatorRef.current = update.state;
          voiceTranscriptRef.current = update.next;
          interimTranscriptRef.current = update.next;
          setInterimTranscript(update.next);
          if (update.next !== update.previous) {
            onVoiceTranscriptRef.current?.(
              update.previous,
              update.next,
            );
          }
        },
        onUserStartedSpeaking: () => {
          if (!isCurrent()) return;
          if (microphoneMutedRef.current || interviewPausedRef.current) return;
          userSpeakingRef.current = true;
          setUserSpeaking(true);
          setBotSpeaking(false);
          turnGenerationRef.current += 1;
        },
        onUserStoppedSpeaking: () => {
          if (!isCurrent()) return;
          if (interviewPausedRef.current) return;
          userSpeakingRef.current = false;
          setUserSpeaking(false);
          if (microphoneMutedRef.current) return;
          voiceTranscriptAccumulatorRef.current =
            noteVoiceTranscriptBoundary(
              voiceTranscriptAccumulatorRef.current,
            );
        },
        onBotStartedSpeaking: () => {
          if (isCurrent()) setBotSpeaking(true);
        },
        onBotStoppedSpeaking: () => {
          if (isCurrent()) setBotSpeaking(false);
        },
        onBotInterrupted: () => {
          if (isCurrent()) setBotSpeaking(false);
        },
        onClientUserAudioLevel: (level) => {
          if (isCurrent()) userAudioLevelRef.current = toAudioLevel(level);
        },
        onClientBotAudioLevel: (level) => {
          if (isCurrent()) botAudioLevelRef.current = toAudioLevel(level);
        },
        onAvailableMicsUpdated: (mics) => {
          if (isCurrent()) setMicrophones(toDeviceOptions(mics));
        },
        onAvailableSpeakersUpdated: (availableSpeakers) => {
          if (isCurrent()) setSpeakers(toDeviceOptions(availableSpeakers));
        },
        onMicUpdated: (mic) => {
          if (isCurrent()) setSelectedMicrophoneId(mic.deviceId);
        },
        onSpeakerUpdated: (speaker) => {
          if (isCurrent()) setSelectedSpeakerId(speaker.deviceId);
        },
      },
    });
    clientRef.current = client;

    try {
      await client.initDevices();
      await refreshDevices(client);
      await client.connect({
        webrtcRequestParams: {
          endpoint: session.offerUrl,
        },
      });
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        [404, 410].includes(error.status)
      ) {
        clearStoredVoiceSession(window.sessionStorage, interviewId);
        sessionRef.current = null;
      }
      if (isCurrent()) {
        const message = readRealtimeVoiceError(error);
        setSpeechError(message);
        setStatus("disconnected");
        toast.error(message);
      }
      connectionGenerationRef.current += 1;
      clientRef.current = null;
      await client.disconnect().catch(() => undefined);
    } finally {
      connectingRef.current = false;
    }
  }, [
    handleServerMessage,
    refreshDevices,
    resetAudioLevels,
    resetVoiceTranscript,
    resolveSession,
    sendSpeak,
    sendInterviewPause,
    toAudioLevel,
  ]);

  const startAnswer = useCallback(async () => {
    if (interviewPausedRef.current) return;
    const mustResolveExistingTurn = Boolean(
      pendingTurnRef.current || editableFailedTurnRef.current,
    );
    if (clientRef.current?.connected) {
      if (!mustResolveExistingTurn && microphoneMutedRef.current) {
        beginAnswerRecording();
      }
      return;
    }
    if (connectingRef.current) return;

    await startConnection();
    if (
      !mustResolveExistingTurn &&
      clientRef.current?.connected &&
      microphoneMutedRef.current &&
      !interviewPausedRef.current
    ) {
      beginAnswerRecording();
    }
  }, [beginAnswerRecording, startConnection]);

  const finishAnswer = useCallback(
    (draft: string) => {
      const client = clientRef.current;
      const editableFailure = editableFailedTurnRef.current;
      if (
        !client?.connected ||
        pendingTurnRef.current ||
        (!editableFailure &&
          (microphoneMutedRef.current || !manualRecordingRef.current)) ||
        submitting
      ) {
        return;
      }

      const text = draft.trim();
      if (text.length < 2) {
        setSpeechError("请先录入回答或输入至少 2 个字符，再点击“回答完毕”。");
        return;
      }
      if (text.length > 5000) {
        setSpeechError("回答不能超过 5000 个字符，请精简后再点击“回答完毕”。");
        return;
      }

      microphoneMutedRef.current = true;
      setMicrophoneMuted(true);
      client.enableMic(false);
      manualRecordingRef.current = false;
      userSpeakingRef.current = false;
      userAudioLevelRef.current = 0;
      setUserSpeaking(false);
      setSpeechError(null);
      resetVoiceTranscript();
      const turnId = editableFailure
        ? editableFailure.text === text
          ? editableFailure.turnId
          : crypto.randomUUID()
        : crypto.randomUUID();
      editableFailedTurnRef.current = null;
      setAwaitingResubmit(false);
      setSubmitting(true);
      queueUserTurn(text, turnId);
    },
    [queueUserTurn, resetVoiceTranscript, submitting],
  );

  const replaceConflictSession = useCallback(async () => {
    const conflict = conflictRef.current;
    if (!conflict) return;
    connectingRef.current = true;
    try {
      await speechApi.releaseRealtimeVoiceSession(conflict.sessionId);
      clearStoredVoiceSession(window.sessionStorage, interviewId);
      if (sessionRef.current?.sessionId === conflict.sessionId) {
        sessionRef.current = null;
      }
      conflictRef.current = null;
      setSessionConflict(null);
      setSpeechError(null);
    } catch (error) {
      const message = readRealtimeVoiceError(error, "无法释放旧的语音会话。");
      setSpeechError(message);
      toast.error(message);
      connectingRef.current = false;
      return;
    } finally {
      connectingRef.current = false;
    }
    await startConnection();
  }, [interviewId, startConnection]);

  const disconnect = useCallback(async () => {
    const preservePendingRetry = Boolean(pendingTurnRef.current);
    connectionGenerationRef.current += 1;
    connectingRef.current = false;
    resetAudioLevels();
    const client = clientRef.current;
    clientRef.current = null;
    if (client) {
      await client.disconnect().catch(() => undefined);
    }
    const session = sessionRef.current;
    if (session) {
      try {
        await speechApi.releaseRealtimeVoiceSession(session.sessionId);
        setSpeechError(null);
      } catch (error) {
        setSpeechError(
          readRealtimeVoiceError(error, "实时语音会话释放失败，请稍后再试。"),
        );
      }
      sessionRef.current = null;
    } else {
      setSpeechError(null);
    }
    clearStoredVoiceSession(window.sessionStorage, interviewId);
    setStatus("disconnected");
    manualRecordingRef.current = false;
    resetVoiceTranscript();
    microphoneMutedRef.current = true;
    setMicrophoneMuted(true);
    setBotSpeaking(false);
    setUserSpeaking(false);
    setSubmitting(false);
    setInterimTranscript("");
    if (preservePendingRetry) {
      setSpeechError("语音连接已断开；请重新连接并重试上一轮回答。");
    } else {
      pendingTurnRef.current = null;
      editableFailedTurnRef.current = null;
      setPendingRetry(false);
      setAwaitingResubmit(false);
    }
  }, [interviewId, resetAudioLevels, resetVoiceTranscript]);

  const setMicrophone = useCallback((deviceId: string) => {
    setSelectedMicrophoneId(deviceId);
    clientRef.current?.updateMic(deviceId);
  }, []);

  const setSpeaker = useCallback((deviceId: string) => {
    setSelectedSpeakerId(deviceId);
    clientRef.current?.updateSpeaker(deviceId);
  }, []);

  const speak = useCallback(
    (input: RealtimeVoiceSpeakInput) => {
      const client = clientRef.current;
      if (!client) return false;
      return sendSpeak(client, input);
    },
    [sendSpeak],
  );

  useEffect(() => {
    return () => {
      connectionGenerationRef.current += 1;
      const client = clientRef.current;
      clientRef.current = null;
      if (client) void client.disconnect().catch(() => undefined);
    };
  }, []);

  return {
    status,
    connected: status === "connected",
    microphoneMuted,
    botSpeaking,
    userSpeaking,
    submitting,
    interimTranscript,
    speechError,
    sessionConflict,
    pendingRetry,
    awaitingResubmit,
    microphones,
    speakers,
    selectedMicrophoneId,
    selectedSpeakerId,
    connect: startConnection,
    startAnswer,
    disconnect,
    replaceConflictSession,
    retryFailedTurn,
    setMicrophone,
    setSpeaker,
    clearSpeechError: () => setSpeechError(null),
    speak,
    finishAnswer,
    pauseInterview,
    resumeInterview,
    toggleMicrophone,
    getAudioLevel,
  };
}
