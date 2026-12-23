import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { InterviewMessage, InterviewSession } from "@/contracts/interview";
import { ApiClientError } from "@/lib/api/client";
import { interviewApi } from "@/lib/api/interview";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
} from "@/lib/pending-answer";

export interface SubmitAnswerOutcome {
  applied: boolean;
  interviewerMessage: Pick<InterviewMessage, "id" | "content"> | null;
  retryable: boolean;
  editable: boolean;
  errorMessage: string | null;
}

function elapsedSecondsFor(session: InterviewSession, now = Date.now()) {
  if (session.status !== "in_progress") return session.elapsedSeconds;
  const effectiveNow = session.pausedAt
    ? Date.parse(session.pausedAt)
    : now;
  return Math.max(
    0,
    Math.floor(
      (effectiveNow -
        Date.parse(session.startedAt) -
        (session.pausedDurationMs ?? 0)) /
        1000,
    ),
  );
}

export function useInterviewSession(sessionId: string) {
  const router = useRouter();
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [pauseUpdating, setPauseUpdating] = useState(false);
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
        setElapsed(elapsedSecondsFor(data));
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
        setElapsed(elapsedSecondsFor(session));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    session?.pausedAt,
    session?.pausedDurationMs,
    session?.startedAt,
    session?.status,
    session,
  ]);

  async function submitAnswer(
    content: string,
    inputMode: "text" | "voice",
    explicitClientMessageId?: string,
  ): Promise<SubmitAnswerOutcome> {
    const activeSession = session;
    if (
      !activeSession ||
      activeSession.status !== "in_progress" ||
      sendingRef.current ||
      finishingRef.current
    ) {
      return {
        applied: false,
        interviewerMessage: null,
        retryable: false,
        editable: false,
        errorMessage: null,
      };
    }

    const clientMessageId =
      explicitClientMessageId ??
      getOrCreatePendingAnswerId(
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
      if (!explicitClientMessageId) {
        clearPendingAnswerId(window.sessionStorage, activeSession.id);
      }
      return {
        applied: true,
        interviewerMessage: {
          id: result.interviewerMessage.id,
          content: result.interviewerMessage.content,
        },
        retryable: false,
        editable: false,
        errorMessage: null,
      };
    } catch (error) {
      let recovered = false;
      let interviewerMessage: Pick<
        InterviewMessage,
        "id" | "content"
      > | null = null;
      const pausedConflict =
        error instanceof ApiClientError &&
        error.code === "SESSION_PAUSED";
      const recoverable =
        pausedConflict ||
        !(error instanceof ApiClientError) ||
        error.status === 0 ||
        error.status >= 500 ||
        [
          "SESSION_BUSY",
          "SESSION_VERSION_CONFLICT",
        ].includes(error.code);
      const recoveryAttempts = recoverable && !pausedConflict
        ? inputMode === "voice"
          ? 3
          : 1
        : 0;
      for (let attempt = 0; attempt < recoveryAttempts; attempt += 1) {
        if (attempt > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
        }
        try {
          const refreshed = await interviewApi.interview(activeSession.id);
          setSession(refreshed);
          const recoveredCandidate = refreshed.messages?.find(
            (message) =>
              message.role === "candidate" &&
              message.clientMessageId === clientMessageId,
          );
          const recoveredReply = recoveredCandidate
            ? refreshed.messages
                ?.filter(
                  (message) =>
                    message.role === "interviewer" &&
                    message.sequenceNo === recoveredCandidate.sequenceNo + 1,
                )
                .sort((left, right) => left.sequenceNo - right.sequenceNo)[0]
            : undefined;
          if (recoveredReply) {
            recovered = true;
            if (!explicitClientMessageId) {
              clearPendingAnswerId(window.sessionStorage, activeSession.id);
            }
            interviewerMessage = {
              id: recoveredReply.id,
              content: recoveredReply.content,
            };
            break;
          }
        } catch {
          // A later attempt may succeed after a transient network failure.
        }
      }
      const errorMessage =
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : "回答提交失败，请稍后重试";
      const editable =
        !recovered &&
        error instanceof ApiClientError &&
        error.status === 422;
      if (!recovered) {
        if (inputMode !== "voice") {
          toast.error(errorMessage);
        }
      }
      return {
        applied: recovered,
        interviewerMessage,
        retryable:
          !recovered &&
          recoverable &&
          inputMode === "voice" &&
          Boolean(explicitClientMessageId),
        editable,
        errorMessage: recovered ? null : errorMessage,
      };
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

  async function setPaused(paused: boolean) {
    const activeSession = session;
    if (
      !activeSession ||
      activeSession.status !== "in_progress" ||
      sendingRef.current ||
      finishingRef.current ||
      pauseUpdating
    ) {
      return false;
    }
    setPauseUpdating(true);
    try {
      const updated = await interviewApi.setPaused(activeSession.id, paused);
      setSession(updated);
      setElapsed(elapsedSecondsFor(updated));
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "面试暂停状态更新失败",
      );
      return false;
    } finally {
      setPauseUpdating(false);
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
    pauseUpdating,
    timeExpired,
    isComplete,
    progressPercent,
    questionNumber,
    submitAnswer,
    finishInterview,
    setPaused,
  };
}
