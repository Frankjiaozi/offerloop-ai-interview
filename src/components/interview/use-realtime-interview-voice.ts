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
  buildVoiceSpeakMessage,
  clearStoredVoiceSession,
  isOversizedVoiceUserTurnMessage,
  parseRealtimeVoicePlaybackEvent,
  parseVoiceUserTurnMessage,
  readRealtimeVoiceError,
  readStoredVoiceSession,
  VOICE_SPEAK_MESSAGE,
  writeStoredVoiceSession,
  type RealtimeVoiceSpeakInput,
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
  botSpeaking: boolean;
  userSpeaking: boolean;
  submitting: boolean;
  interimTranscript: string;
  speechError: string | null;
  sessionConflict: VoiceSessionConflict | null;
  pendingRetry: boolean;
  microphones: VoiceDeviceOption[];
  speakers: VoiceDeviceOption[];
  selectedMicrophoneId: string;
  selectedSpeakerId: string;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  replaceConflictSession: () => Promise<void>;
  retryFailedTurn: () => void;
  setMicrophone: (deviceId: string) => void;
  setSpeaker: (deviceId: string) => void;
  clearSpeechError: () => void;
  speak: (input: RealtimeVoiceSpeakInput) => boolean;
}

export interface VoiceTurnSubmissionResult {
  speak: RealtimeVoiceSpeakInput | null;
  retryable: boolean;
  errorMessage: string | null;
}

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
}: UseRealtimeInterviewVoiceOptions): RealtimeInterviewVoiceController {
  const [status, setStatus] = useState<RealtimeVoiceStatus>("disconnected");
  const [botSpeaking, setBotSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState(false);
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
  const initialAssistantMessageRef = useRef(initialAssistantMessage);
  const initialAssistantSpokenRef = useRef(false);
  const turnGenerationRef = useRef(0);
  const settledTurnIdsRef = useRef(new Set<string>());
  const pendingTurnRef = useRef<{
    text: string;
    turnId: string;
  } | null>(null);
  const currentUtteranceIdRef = useRef<string | null>(null);
  const submissionChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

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
              setPendingRetry(true);
              const message =
                result.errorMessage ?? "回答提交失败，请使用同一回合重试。";
              setSpeechError(message);
              toast.error(message);
              return;
            }
            if (result.errorMessage) {
              setSpeechError(result.errorMessage);
              toast.error(result.errorMessage);
              return;
            }
            if (
              result.speak &&
              clientRef.current === client &&
              client.connected &&
              generation === turnGenerationRef.current
            ) {
              sendSpeak(client, {
                ...result.speak,
                replyToTurnId: turnId,
              });
            }
          } catch (error) {
            settledTurnIdsRef.current.delete(turnId);
            pendingTurnRef.current = { text, turnId };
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
        queueUserTurn(turn.text, turn.turnId);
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
    [queueUserTurn],
  );

  const resolveSession = useCallback(async () => {
    const stored = readStoredVoiceSession(
      window.sessionStorage,
      interviewId,
    );
    if (stored) return stored;

    try {
      const created = await speechApi.createRealtimeVoiceSession({
        interviewId,
      });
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
      enableMic: true,
      enableCam: false,
      connectionTimeoutMs: 30_000,
      callbacks: {
        onConnected: () => {
          if (!isCurrent()) return;
          setStatus("connected");
          setSpeechError(null);
          const current = clientRef.current;
          if (current) void refreshDevices(current);
        },
        onDisconnected: () => {
          if (!isCurrent()) return;
          clientRef.current = null;
          setStatus("disconnected");
          setBotSpeaking(false);
          setUserSpeaking(false);
          setSubmitting(false);
          setSpeechError(
            "实时语音连接已断开，原会话仍保留；在到期前重新连接即可继续。",
          );
        },
        onError: (message: RTVIMessage) => {
          if (!isCurrent()) return;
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
          setInterimTranscript(data.text.trim());
        },
        onUserStartedSpeaking: () => {
          if (!isCurrent()) return;
          setUserSpeaking(true);
          setBotSpeaking(false);
          turnGenerationRef.current += 1;
        },
        onUserStoppedSpeaking: () => {
          if (!isCurrent()) return;
          setUserSpeaking(false);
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
  }, [handleServerMessage, refreshDevices, resolveSession, sendSpeak]);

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
    connectionGenerationRef.current += 1;
    connectingRef.current = false;
    const client = clientRef.current;
    clientRef.current = null;
    if (client) {
      await client.disconnect().catch(() => undefined);
    }
    const session = sessionRef.current;
    if (session) {
      try {
        await speechApi.releaseRealtimeVoiceSession(session.sessionId);
      } catch (error) {
        setSpeechError(
          readRealtimeVoiceError(error, "实时语音会话释放失败，请稍后再试。"),
        );
      }
      sessionRef.current = null;
    }
    clearStoredVoiceSession(window.sessionStorage, interviewId);
    setStatus("disconnected");
    setBotSpeaking(false);
    setUserSpeaking(false);
    setSubmitting(false);
    setInterimTranscript("");
    pendingTurnRef.current = null;
    setPendingRetry(false);
  }, [interviewId]);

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
    botSpeaking,
    userSpeaking,
    submitting,
    interimTranscript,
    speechError,
    sessionConflict,
    pendingRetry,
    microphones,
    speakers,
    selectedMicrophoneId,
    selectedSpeakerId,
    connect: startConnection,
    disconnect,
    replaceConflictSession,
    retryFailedTurn,
    setMicrophone,
    setSpeaker,
    clearSpeechError: () => setSpeechError(null),
    speak,
  };
}
