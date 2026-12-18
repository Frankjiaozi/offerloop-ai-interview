import { Mic, PhoneOff, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RealtimeInterviewVoiceController } from "./use-realtime-interview-voice";

interface InterviewVoiceControlsProps {
  voice: RealtimeInterviewVoiceController;
}

export function InterviewVoiceTrigger({
  voice,
}: InterviewVoiceControlsProps) {
  const connecting = voice.status === "connecting";

  return (
    <button
      type="button"
      className={`icon-button ${voice.connected ? "recording" : ""}`}
      onClick={() => {
        if (voice.connected) {
          void voice.disconnect();
        } else if (!connecting) {
          void voice.connect();
        }
      }}
      disabled={connecting}
      title={
        voice.connected
          ? "结束实时语音面试"
          : connecting
            ? "正在连接实时语音"
            : "开始实时语音面试"
      }
      aria-label={
        voice.connected
          ? "结束实时语音面试"
          : connecting
            ? "正在连接实时语音"
            : "开始实时语音面试"
      }
    >
      {connecting ? (
        <span className="spinner" />
      ) : voice.connected ? (
        <PhoneOff size={17} />
      ) : (
        <Mic size={17} />
      )}
    </button>
  );
}

function voiceStatusText(voice: RealtimeInterviewVoiceController) {
  if (voice.status === "connecting") {
    return "正在连接实时语音服务，请允许使用麦克风……";
  }
  if (!voice.connected) {
    return "点击麦克风开始实时语音面试，连接后可直接开口交流。";
  }
  if (voice.botSpeaking) {
    return "面试官正在说话，直接开口即可打断。";
  }
  if (voice.submitting) {
    return "已收到回答，正在提交并生成下一条追问……";
  }
  if (voice.userSpeaking) {
    return "正在听你说话……";
  }
  return "实时语音已连接，请直接说出你的回答。";
}

export function InterviewVoiceDetails({
  voice,
}: InterviewVoiceControlsProps) {
  return (
    <>
      {voice.connected && (
        <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
          {voice.microphones.length > 0 && (
            <select
              className="h-8 max-w-[230px] rounded-lg border border-[var(--line)] bg-white px-2 text-[10px] text-[var(--ink-soft)]"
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
          )}
          {voice.speakers.length > 0 && (
            <select
              className="h-8 max-w-[230px] rounded-lg border border-[var(--line)] bg-white px-2 text-[10px] text-[var(--ink-soft)]"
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
          )}
        </div>
      )}

      {voice.speechError && (
        <div
          className="mt-3 flex items-start gap-2 rounded-xl border border-[rgba(181,73,63,0.18)] bg-[var(--danger-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--danger)]"
          role="alert"
        >
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <span>{voice.speechError}</span>
            {voice.pendingRetry && (
              <Button
                variant="secondary"
                onClick={() => voice.retryFailedTurn()}
              >
                重试提交上一轮回答
              </Button>
            )}
          </div>
        </div>
      )}

      {voice.sessionConflict && (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(181,73,63,0.18)] bg-[var(--danger-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--danger)]"
          role="alert"
        >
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

      <div
        className="mt-3 rounded-xl border border-[var(--line)] bg-white/65 px-3 py-2 text-[11px] text-[var(--ink-soft)]"
        role="status"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">{voiceStatusText(voice)}</span>
          {voice.connected && (
            <span className="text-[10px] text-[var(--muted)]">
              实时语音
            </span>
          )}
        </div>
        {voice.connected && voice.interimTranscript && (
          <div className="mt-1 text-[10px] leading-5 text-[var(--muted)]">
            实时识别：{voice.interimTranscript}
          </div>
        )}
      </div>
    </>
  );
}
