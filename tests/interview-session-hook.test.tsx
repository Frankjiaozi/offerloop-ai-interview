// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InterviewSession } from "@/contracts/interview";
import { ApiClientError } from "@/lib/api/client";

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

const interviewApiMock = vi.hoisted(() => ({
  interview: vi.fn(),
  answer: vi.fn(),
  finish: vi.fn(),
  setPaused: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

vi.mock("@/lib/api/interview", () => ({
  interviewApi: interviewApiMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

import { useInterviewSession } from "@/components/interview/use-interview-session";

const interviewId = "8e4c7eb1-b16f-4d28-a561-c55a03f5a9b2";
const clientMessageId = "cfd09030-bd49-48f5-85bd-7fa8b3d9f7ea";
const now = "2026-12-21T10:00:00.000+00:00";

function session(): InterviewSession {
  return {
    id: interviewId,
    roleId: "role-java",
    roleName: "Java 后端开发",
    roleSlug: "java-backend",
    title: "Java 后端专项练习",
    mode: "practice",
    status: "in_progress",
    difficulty: "mid",
    interviewerTone: "neutral",
    questionCount: 5,
    currentQuestionIndex: 0,
    durationMinutes: 30,
    elapsedSeconds: 0,
    overallScore: null,
    startedAt: now,
    completedAt: null,
    pausedAt: null,
    pausedDurationMs: 0,
    currentQuestion: null,
    deadlineAt: "2026-12-21T10:30:00.000+00:00",
    messages: [],
  };
}

function message(
  id: string,
  role: "candidate" | "interviewer",
  sequenceNo: number,
) {
  return {
    id,
    sessionId: interviewId,
    role,
    content: role === "candidate" ? "幂等由唯一键保证。" : "请继续说明。",
    inputMode: role === "candidate" ? ("voice" as const) : null,
    questionId: "question-1",
    isFollowUp: false,
    sequenceNo,
    clientMessageId: role === "candidate" ? clientMessageId : null,
    createdAt: now,
  };
}

describe("面试回答提交 Hook", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    interviewApiMock.interview.mockReset().mockResolvedValue(session());
    interviewApiMock.answer.mockReset();
    interviewApiMock.finish.mockReset();
    interviewApiMock.setPaused.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("语音回答撞上整场暂停时保留同一 turnId，恢复后可以重试", async () => {
    interviewApiMock.answer
      .mockRejectedValueOnce(
        new ApiClientError("SESSION_PAUSED", "面试已暂停", 409),
      )
      .mockResolvedValueOnce({
        candidateMessage: message("candidate-1", "candidate", 2),
        interviewerMessage: message("interviewer-2", "interviewer", 3),
        currentQuestionIndex: 1,
        isComplete: false,
        progress: 0.2,
        usedFollowUp: false,
        nextQuestion: null,
      });

    const { result } = renderHook(() => useInterviewSession(interviewId));
    await waitFor(() => expect(result.current.session).not.toBeNull());

    let firstOutcome: Awaited<
      ReturnType<typeof result.current.submitAnswer>
    >;
    await act(async () => {
      firstOutcome = await result.current.submitAnswer(
        "幂等由唯一键保证。",
        "voice",
        clientMessageId,
      );
    });
    expect(firstOutcome!.retryable).toBe(true);
    expect(firstOutcome!.applied).toBe(false);

    await act(async () => {
      const retried = await result.current.submitAnswer(
        "幂等由唯一键保证。",
        "voice",
        clientMessageId,
      );
      expect(retried.applied).toBe(true);
      expect(retried.retryable).toBe(false);
    });

    expect(interviewApiMock.answer).toHaveBeenCalledTimes(2);
    expect(interviewApiMock.answer).toHaveBeenNthCalledWith(
      1,
      interviewId,
      {
        content: "幂等由唯一键保证。",
        inputMode: "voice",
        clientMessageId,
      },
    );
    expect(interviewApiMock.answer).toHaveBeenNthCalledWith(
      2,
      interviewId,
      {
        content: "幂等由唯一键保证。",
        inputMode: "voice",
        clientMessageId,
      },
    );
  });

  it("回答接口 422 校验失败时允许编辑草稿后重新提交", async () => {
    interviewApiMock.answer.mockRejectedValueOnce(
      new ApiClientError("VALIDATION_ERROR", "回答参数不合法", 422),
    );
    const { result } = renderHook(() => useInterviewSession(interviewId));
    await waitFor(() => expect(result.current.session).not.toBeNull());

    let outcome: Awaited<
      ReturnType<typeof result.current.submitAnswer>
    > | null = null;
    await act(async () => {
      outcome = await result.current.submitAnswer(
        "需要修改的回答。",
        "voice",
        clientMessageId,
      );
    });

    expect(outcome).toMatchObject({
      applied: false,
      retryable: false,
      editable: true,
      errorMessage: "回答参数不合法",
    });
  });
});
