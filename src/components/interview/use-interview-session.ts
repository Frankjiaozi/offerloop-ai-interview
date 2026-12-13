import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { InterviewSession } from "@/contracts/interview";
import { ApiClientError } from "@/lib/api/client";
import { interviewApi } from "@/lib/api/interview";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
} from "@/lib/pending-answer";

export function useInterviewSession(sessionId: string) {
  const router = useRouter();
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const sendingRef = useRef(false);
  const finishingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSession(null);
    interviewApi
      .interview(sessionId)
      .then((data) => {
        if (!active) return;
        if (data.status === "completed") {
          router.replace(`/report/${sessionId}`);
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
      .catch((error: Error) => {
        if (active) toast.error(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, sessionId]);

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

  async function submitAnswer(
    content: string,
    inputMode: "text" | "voice",
  ) {
    const activeSession = session;
    if (
      !activeSession ||
      activeSession.status !== "in_progress" ||
      sendingRef.current ||
      finishingRef.current
    ) {
      return false;
    }

    const clientMessageId = getOrCreatePendingAnswerId(
      window.sessionStorage,
      activeSession.id,
      () => crypto.randomUUID(),
    );
    sendingRef.current = true;
    setSending(true);
    try {
      const result = await interviewApi.answer(activeSession.id, {
        content,
        inputMode,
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
      clearPendingAnswerId(window.sessionStorage, activeSession.id);
      return true;
    } catch (error) {
      let recovered = false;
      if (
        error instanceof ApiClientError &&
        ["SESSION_BUSY", "SESSION_VERSION_CONFLICT"].includes(error.code)
      ) {
        await new Promise((resolve) => window.setTimeout(resolve, 900));
        try {
          const refreshed = await interviewApi.interview(activeSession.id);
          setSession(refreshed);
          recovered = Boolean(
            refreshed.messages?.some(
              (message) =>
                message.role === "candidate" &&
                message.clientMessageId === clientMessageId,
            ),
          );
          if (recovered) {
            clearPendingAnswerId(window.sessionStorage, activeSession.id);
          }
        } catch {
          // The original actionable error below is more useful.
        }
      }
      if (!recovered) {
        toast.error(error instanceof Error ? error.message : "回答提交失败");
      }
      return recovered;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function finishInterview() {
    const activeSession = session;
    if (
      !activeSession ||
      sendingRef.current ||
      finishingRef.current ||
      activeSession.status !== "in_progress"
    ) {
      return false;
    }
    finishingRef.current = true;
    setFinishing(true);
    try {
      await interviewApi.finish(activeSession.id);
      router.push(`/report/${activeSession.id}`);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "报告生成失败");
      finishingRef.current = false;
      setFinishing(false);
      return false;
    }
  }

  const timeExpired =
    session?.status === "in_progress" &&
    elapsed >= session.durationMinutes * 60;
  const isComplete = Boolean(
    session &&
      (session.currentQuestionIndex >= session.questionCount ||
        !session.currentQuestion ||
        timeExpired),
  );
  const progressPercent = session
    ? Math.min(
        1,
        session.currentQuestionIndex / Math.max(session.questionCount, 1),
      ) * 100
    : 0;
  const questionNumber = session
    ? session.currentQuestionIndex + (isComplete ? 0 : 1)
    : 0;

  return {
    session,
    loading,
    elapsed,
    sending,
    finishing,
    timeExpired,
    isComplete,
    progressPercent,
    questionNumber,
    submitAnswer,
    finishInterview,
  };
}
