import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InterviewSessionSchema } from "@/contracts/interview";
import { createDatabase } from "@/server/db/client";
import { createInterview } from "@/server/interview/operations/create";
import { setInterviewPaused } from "@/server/interview/operations/pause";
import { seedDatabase } from "@/server/seed";

const mocks = vi.hoisted(() => ({
  db: null as ReturnType<typeof createDatabase> | null,
  syncVoice: vi.fn(),
}));

vi.mock("@/server/db/runtime", () => ({
  getReadyDatabase: () => {
    if (!mocks.db) throw new Error("test database not initialized");
    return mocks.db;
  },
}));
vi.mock("@/server/speech/realtime-sessions", () => ({
  syncRealtimeVoiceSessionForInterview: mocks.syncVoice,
}));

import { POST } from "@/app/api/interviews/[id]/pause/route";

let db: ReturnType<typeof createDatabase>;

function createSession() {
  return createInterview(db, {
    roleSlug: "java-backend",
    difficulty: "mid",
    mode: "practice",
    questionCount: 3,
    durationMinutes: 20,
    focusAreas: [],
  });
}

async function postPause(
  sessionId: string,
  body: string | object,
): Promise<Response> {
  return POST(
    new Request(`http://localhost/api/interviews/${sessionId}/pause`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: sessionId }) },
  );
}

async function errorBody(response: Response) {
  return (await response.json()) as {
    error: { code: string; message: string; details?: unknown };
  };
}

beforeEach(() => {
  process.env.LLM_PROVIDER = "mock";
  db = createDatabase(":memory:");
  seedDatabase(db);
  mocks.db = db;
  mocks.syncVoice.mockClear();
});

afterEach(() => {
  db.close();
  mocks.db = null;
});

describe("POST /api/interviews/{id}/pause", () => {
  it.each([
    ["非法 JSON", "{", "422", "VALIDATION_ERROR"],
    ["缺少 paused", {}, "422", "VALIDATION_ERROR"],
    ["paused 非 boolean", { paused: "yes" }, "422", "VALIDATION_ERROR"],
  ])("%s 返回 %s", async (_name, body, status, code) => {
    const session = createSession();
    const response = await postPause(session.id, body);

    expect(response.status).toBe(Number(status));
    expect((await errorBody(response)).error.code).toBe(code);
  });

  it("不存在的面试返回 404 SESSION_NOT_FOUND", async () => {
    const response = await postPause(
      "00000000-0000-4000-8000-000000000404",
      { paused: true },
    );

    expect(response.status).toBe(404);
    expect((await errorBody(response)).error.code).toBe("SESSION_NOT_FOUND");
  });

  it("已完成或已放弃的面试返回 409 SESSION_FINISHED", async () => {
    for (const status of ["completed", "abandoned"] as const) {
      const session = createSession();
      db.prepare(
        "UPDATE interview_sessions SET status = ?, paused_at = NULL WHERE id = ?",
      ).run(status, session.id);

      const response = await postPause(session.id, { paused: true });
      expect(response.status).toBe(409);
      expect((await errorBody(response)).error.code).toBe("SESSION_FINISHED");
    }
  });

  it("回答锁或报告锁占用时暂停/恢复均返回 409 SESSION_BUSY", async () => {
    const processing = createSession();
    db.prepare(
      `UPDATE interview_sessions
       SET processing_client_message_id = ?, processing_claimed_at = ?
       WHERE id = ?`,
    ).run("client-1", new Date().toISOString(), processing.id);
    let response = await postPause(processing.id, { paused: true });
    expect(response.status).toBe(409);
    expect((await errorBody(response)).error.code).toBe("SESSION_BUSY");

    const finishing = createSession();
    db.prepare(
      `UPDATE interview_sessions
       SET finishing_token = ?, finishing_started_at = ?
       WHERE id = ?`,
    ).run("finish-1", new Date().toISOString(), finishing.id);
    response = await postPause(finishing.id, { paused: true });
    expect(response.status).toBe(409);
    expect((await errorBody(response)).error.code).toBe("SESSION_BUSY");

    const resuming = createSession();
    setInterviewPaused(db, resuming.id, { paused: true });
    db.prepare(
      `UPDATE interview_sessions
       SET processing_client_message_id = ?, processing_claimed_at = ?
       WHERE id = ?`,
    ).run("client-2", new Date().toISOString(), resuming.id);
    response = await postPause(resuming.id, { paused: false });
    expect(response.status).toBe(409);
    expect((await errorBody(response)).error.code).toBe("SESSION_BUSY");
  });

  it("暂停与恢复成功响应通过 InterviewSessionSchema，且重复请求保持幂等", async () => {
    const session = createSession();

    const first = await postPause(session.id, { paused: true });
    expect(first.status).toBe(200);
    const paused = InterviewSessionSchema.parse(await first.json());
    expect(paused.pausedAt).not.toBeNull();
    expect(paused.pausedDurationMs).toBe(0);
    expect(mocks.syncVoice).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: session.id,
        pausedAt: paused.pausedAt,
      }),
    );

    const duplicatePause = await postPause(session.id, { paused: true });
    expect(InterviewSessionSchema.parse(await duplicatePause.json()).pausedAt).toBe(
      paused.pausedAt,
    );

    const resume = await postPause(session.id, { paused: false });
    const resumed = InterviewSessionSchema.parse(await resume.json());
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.pausedDurationMs).toBeGreaterThanOrEqual(0);
    expect(mocks.syncVoice).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: session.id,
        pausedAt: null,
        deadlineAt: resumed.deadlineAt,
      }),
    );

    const duplicateResume = await postPause(session.id, { paused: false });
    const resumedAgain = InterviewSessionSchema.parse(
      await duplicateResume.json(),
    );
    expect(resumedAgain.pausedAt).toBeNull();
    expect(resumedAgain.pausedDurationMs).toBe(resumed.pausedDurationMs);
  });
});
