import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiClientError } from "@/lib/api/client";
import { speechApi } from "@/lib/api/speech";
import {
  downsampleTo16k,
  encodePcmWav,
  mergeAudioChunks,
} from "@/lib/audio-wav";
import {
  choosePreferredMicrophone,
  type AudioInputDevice,
} from "@/lib/microphone";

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

interface UseInterviewAudioOptions {
  onTranscript: (text: string, durationMs: number) => void;
}

export interface InterviewAudioController {
  listening: boolean;
  startingRecording: boolean;
  transcribing: boolean;
  speechError: string | null;
  speechErrorCode: string | null;
  audioLevel: number;
  audioPeak: number;
  micLabel: string;
  microphones: AudioInputDevice[];
  selectedMicrophoneId: string;
  lastTranscriptionMs: number | null;
  setSelectedMicrophoneId: (deviceId: string) => void;
  clearSpeechError: () => void;
  startRecording: () => Promise<void>;
  finishRecording: () => Promise<void>;
  cancelRecording: () => void;
}

export function useInterviewAudio({
  onTranscript,
}: UseInterviewAudioOptions): InterviewAudioController {
  const [listening, setListening] = useState(false);
  const [startingRecording, setStartingRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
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
  const audioCaptureRef = useRef<AudioCaptureSession | null>(null);
  const recordingTokenRef = useRef(0);
  const recordingStartingRef = useRef(false);
  const audioFrameRef = useRef<number | null>(null);
  const audioPeakRef = useRef(0);
  const recordingTimerRef = useRef<number | null>(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const detachAudioCapture = useCallback(() => {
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
  }, []);

  const releaseAudioCapture = useCallback(() => {
    detachAudioCapture();
    setAudioLevel(0);
  }, [detachAudioCapture]);

  const clearSpeechError = useCallback(() => {
    setSpeechError(null);
    setSpeechErrorCode(null);
  }, []);

  const refreshMicrophones = useCallback(async (selectDefault = false) => {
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
  }, []);

  const finishRecording = useCallback(async () => {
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
      const result = await speechApi.transcribeSpeech(wav);
      if (token !== recordingTokenRef.current) return;
      onTranscriptRef.current(result.text, result.durationMs);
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
  }, [detachAudioCapture]);

  const startRecording = useCallback(async () => {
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
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }
      const context = new AudioContext({ latencyHint: "interactive" });
      openedContext = context;
      await context.resume();
      if (token !== recordingTokenRef.current) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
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
  }, [
    finishRecording,
    listening,
    refreshMicrophones,
    releaseAudioCapture,
    selectedMicrophoneId,
    transcribing,
  ]);

  const cancelRecording = useCallback(() => {
    recordingTokenRef.current += 1;
    recordingStartingRef.current = false;
    setStartingRecording(false);
    releaseAudioCapture();
    setListening(false);
    setTranscribing(false);
  }, [releaseAudioCapture]);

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
  }, [refreshMicrophones]);

  useEffect(() => {
    return () => {
      recordingTokenRef.current += 1;
      if (recordingTimerRef.current !== null) {
        window.clearTimeout(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      releaseAudioCapture();
    };
  }, [releaseAudioCapture]);

  return {
    listening,
    startingRecording,
    transcribing,
    speechError,
    speechErrorCode,
    audioLevel,
    audioPeak,
    micLabel,
    microphones,
    selectedMicrophoneId,
    lastTranscriptionMs,
    setSelectedMicrophoneId,
    clearSpeechError,
    startRecording,
    finishRecording,
    cancelRecording,
  };
}
