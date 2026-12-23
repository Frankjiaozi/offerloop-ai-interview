"use client";

import { Check, Mic, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RealtimeInterviewVoiceController } from "./use-realtime-interview-voice";

interface InterviewVoiceControlsProps {
  voice: RealtimeInterviewVoiceController;
}

export function InterviewVoiceTrigger({
  voice,
  answerText,
}: InterviewVoiceControlsProps & { answerText: string }) {
  const connecting = voice.status === "connecting";
  const recording = voice.connected && !voice.microphoneMuted;
  const submitting = voice.connected && voice.submitting;
  const reconnecting =
    !voice.connected && (voice.pendingRetry || voice.awaitingResubmit);
  const retrying = voice.connected && voice.pendingRetry;
  const resubmitting = voice.connected && voice.awaitingResubmit;
  const label = connecting
    ? "正在连接"
    : reconnecting
      ? "重新连接"
      : submitting
        ? "正在提交"
        : retrying
          ? "重试提交"
          : resubmitting
            ? "重新提交"
            : recording
              ? "回答完毕"
              : "开始回答";

  return (
    <button
      type="button"
      className={`room-voice-answer-button ${recording ? "recording" : ""} ${
        submitting ? "submitting" : ""
      }`}
      onClick={() => {
        if (voice.pendingRetry) {
          if (voice.connected) voice.retryFailedTurn();
          else void voice.connect();
        } else if (voice.awaitingResubmit) {
          if (voice.connected) voice.finishAnswer(answerText);
          else void voice.connect();
        } else if (recording) {
          voice.finishAnswer(answerText);
        } else if (!voice.submitting) {
          void voice.startAnswer();
        }
      }}
      disabled={connecting || submitting}
      title={label}
      aria-label={label}
    >
      {connecting ? (
        <span className="spinner" />
      ) : submitting ? (
        <span className="spinner" />
      ) : recording || retrying || resubmitting ? (
        <Check size={18} strokeWidth={2.6} />
      ) : (
        <Mic size={18} />
      )}
      <span>{label}</span>
    </button>
  );
}

export function InterviewVoiceDetails({
  voice,
}: InterviewVoiceControlsProps) {
  const hasDetails = Boolean(
    voice.connected ||
      voice.speechError ||
      voice.sessionConflict,
  );
  if (!hasDetails) return null;

  return (
    <div className="room-voice-details">
      {voice.connected && (
        <div className="room-device-selects">
          {voice.microphones.length > 0 && (
            <label>
              <span>麦克风</span>
              <select
                value={voice.selectedMicrophoneId}
                onChange={(event) => {
                  voice.setMicrophone(event.target.value);
                  voice.clearSpeechError();
                }}
                aria-label="麦克风输入设备"
              >
                {voice.microphones.map((device) => (
                  <option value={device.deviceId} key={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {voice.speakers.length > 0 && (
            <label>
              <span>扬声器</span>
              <select
                value={voice.selectedSpeakerId}
                onChange={(event) => {
                  voice.setSpeaker(event.target.value);
                  voice.clearSpeechError();
                }}
                aria-label="扬声器输出设备"
              >
                {voice.speakers.map((device) => (
                  <option value={device.deviceId} key={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {voice.speechError && (
        <div className="room-voice-alert" role="alert">
          <TriangleAlert size={15} />
          <span>{voice.speechError}</span>
          {voice.pendingRetry && (
            <Button
              variant="secondary"
              onClick={() => {
                if (voice.connected) voice.retryFailedTurn();
                else void voice.connect();
              }}
            >
              {voice.connected ? "重试提交上一轮回答" : "重新连接并重试"}
            </Button>
          )}
        </div>
      )}

      {voice.connected && !voice.pendingRetry && (
        <div className="room-voice-text-switch">
          <Button
            variant="secondary"
            onClick={() => void voice.disconnect()}
          >
            断开语音并改用文字
          </Button>
        </div>
      )}

      {voice.sessionConflict && (
        <div className="room-voice-alert" role="alert">
          <TriangleAlert size={15} />
          <span>
            已有一个活跃语音会话（到期时间：
            {new Date(voice.sessionConflict.expiresAt).toLocaleString()}）。
            不会自动接管；确认释放后才能重新创建。
          </span>
          <Button
            variant="secondary"
            onClick={() => void voice.replaceConflictSession()}
          >
            释放旧会话并重连
          </Button>
        </div>
      )}
    </div>
  );
}
