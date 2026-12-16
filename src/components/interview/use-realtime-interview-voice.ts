"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PipecatClient,
  type RTVIMessage,
  type TranscriptData,
} from "@pipecat-ai/client-js";
import { SmallWebRTCTransport } from "@pipecat-ai/small-webrtc-transport";
import { toast } from "sonner";
import {
  getVoiceGatewayOfferUrl,
  parseVoiceUserTurnMessage,
  readRealtimeVoiceError,
  VOICE_SPEAK_MESSAGE,
} from "@/lib/realtime-voice";

export type RealtimeVoiceStatus =
  | "disconnected"
  | "connecting"
  | "connected";

export interface VoiceDeviceOption {
  deviceId: string;
  label: string;
}

export interface RealtimeInterviewVoiceController {
  status: RealtimeVoiceStatus;
  connected: boolean;
  botSpeaking: boolean;
  userSpeaking: boolean;
  submitting: boolean;
  interimTranscript: string;
  speechError: string | null;
  microphones: VoiceDeviceOption[];
  speakers: VoiceDeviceOption[];
  selectedMicrophoneId: string;
  selectedSpeakerId: string;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  setMicrophone: (deviceId: string) => void;
  setSpeaker: (deviceId: string) => void;
  clearSpeechError: () => void;
  speak: (text: string) => boolean;
}

interface UseRealtimeInterviewVoiceOptions {
  initialAssistantText: string;
  onFinalTranscript: (text: string) => Promise<string | null>;
}

function toDeviceOptions(devices: MediaDeviceInfo[]): VoiceDeviceOption[] {
  return devices.map((device, index) => ({
    deviceId: device.deviceId,
    label: device.label || (device.kind === "audioinput"
      ? `麦克风 ${index + 1}`
      : `扬声器 ${index + 1}`),
  }));
}

function selectedDeviceId(
  device: MediaDeviceInfo | Record<string, never>,
) {
  return "deviceId" in device ? device.deviceId : "";
}

export function useRealtimeInterviewVoice({
  initialAssistantText,
  onFinalTranscript,
}: UseRealtimeInterviewVoiceOptions): RealtimeInterviewVoiceController {
  const [status, setStatus] = useState<RealtimeVoiceStatus>("disconnected");
  const [botSpeaking, setBotSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [microphones, setMicrophones] = useState<VoiceDeviceOption[]>([]);
  const [speakers, setSpeakers] = useState<VoiceDeviceOption[]>([]);
  const [selectedMicrophoneId, setSelectedMicrophoneId] = useState("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState("");

  const clientRef = useRef<PipecatClient | null>(null);
  const connectingRef = useRef(false);
  const connectionGenerationRef = useRef(0);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const initialAssistantTextRef = useRef(initialAssistantText);
  const initialAssistantSpokenRef = useRef(false);
  const turnGenerationRef = useRef(0);
  const lastTurnIdRef = useRef("");
  const submissionChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    initialAssistantTextRef.current = initialAssistantText;
  }, [initialAssistantText]);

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

  const queueUserTurn = useCallback((text: string, turnId: string) => {
    const client = clientRef.current;
    if (!client || !client.connected) return;
    if (lastTurnIdRef.current === turnId) return;
    lastTurnIdRef.current = turnId;
    setInterimTranscript("");

    const generation = turnGenerationRef.current;
    submissionChainRef.current = submissionChainRef.current.then(
      async () => {
        if (clientRef.current !== client || !client.connected) return;
        setSubmitting(true);
        setSpeechError(null);
        try {
          const reply = await onFinalTranscriptRef.current(text);
          if (
            reply?.trim() &&
            clientRef.current === client &&
            client.connected &&
            generation === turnGenerationRef.current
          ) {
            client.sendClientMessage(VOICE_SPEAK_MESSAGE, {
              text: reply.trim(),
            });
          }
        } catch (error) {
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
  }, []);

  const handleServerMessage = useCallback(
    (data: unknown) => {
      const turn = parseVoiceUserTurnMessage(data);
      if (turn) queueUserTurn(turn.text, turn.turnId);
    },
    [queueUserTurn],
  );

  const connect = useCallback(async () => {
    if (clientRef.current || connectingRef.current) return;

    connectingRef.current = true;
    setStatus("connecting");
    setSpeechError(null);
    setInterimTranscript("");
    setBotSpeaking(false);
    setUserSpeaking(false);
    setSubmitting(false);
    initialAssistantSpokenRef.current = false;
    lastTurnIdRef.current = "";
    turnGenerationRef.current += 1;
    submissionChainRef.current = Promise.resolve();
    const generation = connectionGenerationRef.current + 1;
    connectionGenerationRef.current = generation;
    const isCurrent = () =>
      connectionGenerationRef.current === generation &&
      clientRef.current !== null;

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
          setSpeechError("实时语音连接已断开，请重新连接。");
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
          const initial = initialAssistantTextRef.current.trim();
          if (!initial) return;
          initialAssistantSpokenRef.current = true;
          clientRef.current?.sendClientMessage(VOICE_SPEAK_MESSAGE, {
            text: initial,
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
          endpoint: getVoiceGatewayOfferUrl(),
        },
      });
    } catch (error) {
      if (isCurrent()) {
        const message = readRealtimeVoiceError(error);
        setSpeechError(message);
        setStatus("disconnected");
        toast.error(message);
      }
      connectionGenerationRef.current += 1;
      clientRef.current = null;
      await client.disconnect().catch(() => undefined);
      connectingRef.current = false;
    } finally {
      connectingRef.current = false;
    }
  }, [handleServerMessage, refreshDevices]);

  const disconnect = useCallback(async () => {
    connectionGenerationRef.current += 1;
    connectingRef.current = false;
    const client = clientRef.current;
    clientRef.current = null;
    if (client) {
      await client.disconnect().catch(() => undefined);
    }
    setStatus("disconnected");
    setBotSpeaking(false);
    setUserSpeaking(false);
    setSubmitting(false);
    setInterimTranscript("");
  }, []);

  const setMicrophone = useCallback((deviceId: string) => {
    setSelectedMicrophoneId(deviceId);
    clientRef.current?.updateMic(deviceId);
  }, []);

  const setSpeaker = useCallback((deviceId: string) => {
    setSelectedSpeakerId(deviceId);
    clientRef.current?.updateSpeaker(deviceId);
  }, []);

  const speak = useCallback((text: string) => {
    const client = clientRef.current;
    const content = text.trim();
    if (!client || !client.connected || !content) return false;
    client.sendClientMessage(VOICE_SPEAK_MESSAGE, { text: content });
    return true;
  }, []);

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
    microphones,
    speakers,
    selectedMicrophoneId,
    selectedSpeakerId,
    connect,
    disconnect,
    setMicrophone,
    setSpeaker,
    clearSpeechError: () => setSpeechError(null),
    speak,
  };
}
