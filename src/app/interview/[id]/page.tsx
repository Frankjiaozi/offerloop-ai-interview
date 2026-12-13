"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { FinishInterviewDialog } from "@/components/interview/finish-interview-dialog";
import {
  InterviewComposer,
  MAX_ANSWER_LENGTH,
} from "@/components/interview/interview-composer";
import { InterviewMessageList } from "@/components/interview/interview-message-list";
import { InterviewSidebar } from "@/components/interview/interview-sidebar";
import { useInterviewAudio } from "@/components/interview/use-interview-audio";
import { useInterviewSession } from "@/components/interview/use-interview-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils";

export default function InterviewRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [input, setInput] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [finishConfirm, setFinishConfirm] = useState(false);
  const answerInputRef = useRef("");

  useEffect(() => {
    answerInputRef.current = input;
  }, [input]);

  const audio = useInterviewAudio({
    onTranscript(text) {
      const prefix = answerInputRef.current.trimEnd();
      const merged = [prefix, text].filter(Boolean).join(prefix ? " " : "");
      const limited = merged.slice(0, MAX_ANSWER_LENGTH);
      answerInputRef.current = limited;
      setInput(limited);
      setUsedVoice(true);
      if (merged.length > MAX_ANSWER_LENGTH) {
        toast.warning(
          `回答超过 ${MAX_ANSWER_LENGTH} 字，已保留前 ${MAX_ANSWER_LENGTH} 字。`,
        );
      }
    },
  });
  const room = useInterviewSession(id);

  function handleInputChange(value: string) {
    answerInputRef.current = value;
    setInput(value);
    if (!audio.listening) {
      setUsedVoice(false);
    }
  }

  async function sendAnswer() {
    const session = room.session;
    if (
      !session ||
      !input.trim() ||
      room.sending ||
      audio.startingRecording ||
      audio.transcribing
    ) {
      return;
    }
    const deadlineReached =
      Date.now() >=
      Date.parse(session.startedAt) + session.durationMinutes * 60_000;
    if (deadlineReached) {
      toast.error("本次面试时间已到，请先生成能力报告");
      return;
    }

    const content = input.trim();
    audio.cancelRecording();
    const applied = await room.submitAnswer(
      content,
      usedVoice ? "voice" : "text",
    );
    if (applied) {
      answerInputRef.current = "";
      setInput("");
      setUsedVoice(false);
    }
  }

  async function finishInterview() {
    if (
      !room.session ||
      room.finishing ||
      room.sending ||
      audio.startingRecording
    ) {
      return;
    }
    audio.cancelRecording();
    const completed = await room.finishInterview();
    if (!completed) {
      setFinishConfirm(false);
    }
  }

  if (room.loading) {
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

  if (!room.session) {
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

  const { session } = room;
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
                  {formatDuration(room.elapsed)}
                </Badge>
                <Badge tone="accent">
                  {Math.round(room.progressPercent)}% 完成
                </Badge>
                {room.timeExpired && <Badge tone="signal">时间已到</Badge>}
              </div>
            </header>

            <InterviewMessageList
              messages={session.messages ?? []}
              sending={room.sending}
            />

            <InterviewComposer
              input={input}
              sending={room.sending}
              isComplete={room.isComplete}
              timeExpired={room.timeExpired}
              audio={audio}
              onInputChange={handleInputChange}
              onSend={() => void sendAnswer()}
              onRequestFinish={() => setFinishConfirm(true)}
            />
          </section>

          <InterviewSidebar
            session={session}
            progressPercent={room.progressPercent}
            questionNumber={room.questionNumber}
            sending={room.sending}
            finishing={room.finishing}
            startingRecording={audio.startingRecording}
            onRequestFinish={() => setFinishConfirm(true)}
          />
        </div>
      </div>

      <FinishInterviewDialog
        open={finishConfirm}
        finishing={room.finishing}
        sending={room.sending}
        startingRecording={audio.startingRecording}
        onOpenChange={setFinishConfirm}
        onConfirm={() => void finishInterview()}
      />
    </AppShell>
  );
}
