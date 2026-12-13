import { describe, expect, it } from "vitest";
import {
  CreateInterviewRequestSchema,
  SubmitAnswerRequestSchema,
} from "@/contracts/interview";
import { InterviewReportSchema } from "@/contracts/report";
import {
  SpeechSettingsSchema,
  SpeechTranscriptionSchema,
  UpdateSpeechSettingsSchema,
} from "@/contracts/speech";

describe("API 契约", () => {
  it("为创建面试请求补齐安全默认值", () => {
    const parsed = CreateInterviewRequestSchema.parse({
      roleSlug: "java-backend",
    });

    expect(parsed).toMatchObject({
      difficulty: "mid",
      mode: "practice",
      questionCount: 5,
      durationMinutes: 30,
      focusAreas: [],
    });
  });

  it("拒绝过短或空白回答", () => {
    expect(() =>
      SubmitAnswerRequestSchema.parse({
        content: "  ",
        clientMessageId: "b7c83f87-6a40-4501-9903-22093a36e60d",
      }),
    ).toThrow();
  });

  it("约束报告分数在 0 到 100 之间", () => {
    const report = {
      id: "report-1",
      sessionId: "session-1",
      roleName: "Java 后端工程师",
      overallScore: 87,
      level: "表现良好" as const,
      summary: "回答结构清楚。",
      dimensions: [
        {
          key: "technical" as const,
          label: "技术正确性",
          score: 84,
          feedback: "核心概念准确。",
        },
        {
          key: "depth" as const,
          label: "知识深度",
          score: 80,
          feedback: "能够解释关键原理。",
        },
        {
          key: "logic" as const,
          label: "逻辑严谨性",
          score: 85,
          feedback: "层次清楚。",
        },
        {
          key: "communication" as const,
          label: "表达沟通",
          score: 86,
          feedback: "表达自然。",
        },
        {
          key: "roleFit" as const,
          label: "岗位匹配度",
          score: 83,
          feedback: "关注了真实工程场景。",
        },
      ],
      strengths: ["能够先给结论"],
      improvements: ["补充边界条件"],
      actionPlan: ["复习索引失效场景"],
      questionReviews: [],
      generatedAt: new Date().toISOString(),
      provider: "mock" as const,
      completion: {
        reason: "all_questions" as const,
        answeredQuestions: 5,
        totalQuestions: 5,
      },
    };

    expect(InterviewReportSchema.parse(report).overallScore).toBe(87);
    expect(() =>
      InterviewReportSchema.parse({ ...report, overallScore: 120 }),
    ).toThrow();
    expect(() =>
      InterviewReportSchema.parse({
        ...report,
        dimensions: report.dimensions.slice(0, 4),
      }),
    ).toThrow();
  });

  it("约束阿里云语音设置与转写结果", () => {
    expect(
      UpdateSpeechSettingsSchema.parse({
        regionId: "cn-beijing",
        appKey: "app-key",
      }),
    ).toMatchObject({
      regionId: "cn-beijing",
      appKey: "app-key",
      clearCredentials: false,
    });
    expect(() =>
      UpdateSpeechSettingsSchema.parse({
        regionId: "us-east-1",
      }),
    ).toThrow();
    expect(
      SpeechSettingsSchema.parse({
        provider: "aliyun",
        regionId: "cn-shanghai",
        appKeyHint: "",
        hasAppKey: false,
        hasAccessKeyId: false,
        hasAccessKeySecret: false,
        configured: false,
      }),
    ).toMatchObject({
      provider: "aliyun",
      configured: false,
    });
    expect(
      SpeechTranscriptionSchema.parse({
        text: "这是一次语音回答。",
        provider: "aliyun",
        durationMs: 1200,
        taskId: "task-1",
      }),
    ).toMatchObject({ provider: "aliyun", durationMs: 1200 });
    expect(() =>
      SpeechTranscriptionSchema.parse({
        text: "",
        provider: "aliyun",
        durationMs: 1200,
        taskId: null,
      }),
    ).toThrow();
  });
});
