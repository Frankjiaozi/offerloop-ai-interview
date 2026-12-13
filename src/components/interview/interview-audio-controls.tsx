import { Mic, MicOff, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { InterviewAudioController } from "./use-interview-audio";

interface InterviewAudioControlsProps {
  audio: InterviewAudioController;
}

export function InterviewAudioTrigger({
  audio,
}: InterviewAudioControlsProps) {
  return (
    <button
      type="button"
      className={`icon-button ${audio.listening ? "recording" : ""}`}
      onClick={
        audio.listening
          ? () => void audio.finishRecording()
          : () => void audio.startRecording()
      }
      disabled={audio.startingRecording || audio.transcribing}
      title={audio.listening ? "停止并识别" : "开始录音"}
      aria-label={audio.listening ? "停止录音并识别" : "开始录音"}
    >
      {audio.startingRecording || audio.transcribing ? (
        <span className="spinner" />
      ) : audio.listening ? (
        <MicOff size={17} />
      ) : (
        <Mic size={17} />
      )}
    </button>
  );
}

export function InterviewAudioDetails({
  audio,
}: InterviewAudioControlsProps) {
  function openSpeechSettings() {
    window.location.href = "/settings#speech";
  }

  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
        {audio.microphones.length > 0 && (
          <select
            className="h-8 max-w-[230px] rounded-lg border border-[var(--line)] bg-white px-2 text-[10px] text-[var(--ink-soft)]"
            value={audio.selectedMicrophoneId}
            disabled={audio.listening || audio.transcribing}
            onChange={(event) => {
              audio.setSelectedMicrophoneId(event.target.value);
              audio.clearSpeechError();
            }}
            aria-label="麦克风输入设备"
          >
            {audio.microphones.map((device) => (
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

      {audio.speechError && (
        <div
          className="mt-3 flex flex-col gap-2 rounded-xl border border-[rgba(181,73,63,0.18)] bg-[var(--danger-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--danger)] sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <span className="flex items-start gap-2">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" />
            <span>
              {audio.speechError}
              {audio.speechErrorCode && `（${audio.speechErrorCode}）`}
            </span>
          </span>
          {[
            "SPEECH_NOT_CONFIGURED",
            "SPEECH_AUTH_FAILED",
          ].includes(audio.speechErrorCode ?? "") && (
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

      {audio.listening && (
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
              {audio.audioPeak >= 5
                ? `已采集到声音 · 峰值 ${audio.audioPeak}%`
                : "尚未检测到有效声音"}
            </span>
          </div>
          <div className="progress-track mt-2">
            <div style={{ width: `${audio.audioLevel}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-[var(--muted)]">
            <span>实时音量 {audio.audioLevel}%</span>
            <span>{audio.micLabel || "正在读取输入设备"}</span>
          </div>
        </div>
      )}

      {audio.transcribing && (
        <div
          className="mt-3 rounded-xl border border-[rgba(20,107,79,0.12)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] leading-5 text-[var(--accent-ink)]"
          role="status"
          aria-live="polite"
        >
          正在上传阿里云一句话识别，通常需要 1–3 秒……
        </div>
      )}

      {!audio.listening &&
        !audio.transcribing &&
        !audio.speechError &&
        audio.lastTranscriptionMs !== null && (
        <div
          className="mt-3 rounded-xl border border-[rgba(20,107,79,0.12)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] text-[var(--accent-ink)]"
          role="status"
        >
          阿里云识别完成，音频时长{" "}
          {(audio.lastTranscriptionMs / 1000).toFixed(1)} 秒
        </div>
      )}
    </>
  );
}
