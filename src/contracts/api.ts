import { z } from "zod";

export const IsoDateTimeSchema = z.iso.datetime({ offset: true });

export const DifficultySchema = z.enum(["junior", "mid", "senior"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const InterviewModeSchema = z.enum(["practice", "stress"]);
export type InterviewMode = z.infer<typeof InterviewModeSchema>;

export const InputModeSchema = z.enum(["text", "voice"]);
export type InputMode = z.infer<typeof InputModeSchema>;

export const SessionStatusSchema = z.enum([
  "in_progress",
  "completed",
  "abandoned",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const QuestionCategorySchema = z.enum([
  "technical",
  "project",
  "scenario",
  "behavior",
]);
export type QuestionCategory = z.infer<typeof QuestionCategorySchema>;

export const DimensionKeySchema = z.enum([
  "technical",
  "depth",
  "logic",
  "communication",
  "roleFit",
]);
export type DimensionKey = z.infer<typeof DimensionKeySchema>;

export const DimensionSchema = z.object({
  key: DimensionKeySchema,
  label: z.string(),
  score: z.number().min(0).max(100),
  feedback: z.string(),
});
export type Dimension = z.infer<typeof DimensionSchema>;

export const RoleSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  shortName: z.string(),
  description: z.string(),
  icon: z.string(),
  accent: z.string(),
  competencies: z.array(z.string()),
  interviewFocus: z.array(z.string()),
  recommendedMinutes: z.number().int().positive(),
});
export type Role = z.infer<typeof RoleSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  category: QuestionCategorySchema,
  prompt: z.string(),
  intent: z.string(),
  difficulty: DifficultySchema,
  followUps: z.array(z.string()),
  referencePoints: z.array(z.string()),
});
export type Question = z.infer<typeof QuestionSchema>;

export const KnowledgeSnippetSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  title: z.string(),
  source: z.string(),
  content: z.string(),
  score: z.number(),
});
export type KnowledgeSnippet = z.infer<typeof KnowledgeSnippetSchema>;

export const KnowledgeSourceRefSchema = z.object({
  id: z.string(),
  title: z.string(),
  source: z.string(),
  excerpt: z.string(),
});
export type KnowledgeSourceRef = z.infer<typeof KnowledgeSourceRefSchema>;

export const InterviewMessageSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  role: z.enum(["interviewer", "candidate", "system"]),
  content: z.string(),
  inputMode: InputModeSchema.nullable(),
  questionId: z.string().nullable(),
  isFollowUp: z.boolean(),
  sequenceNo: z.number().int().positive(),
  clientMessageId: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type InterviewMessage = z.infer<typeof InterviewMessageSchema>;

export const InterviewSessionSchema = z.object({
  id: z.string(),
  roleId: z.string(),
  roleName: z.string(),
  roleSlug: z.string(),
  title: z.string(),
  mode: InterviewModeSchema,
  status: SessionStatusSchema,
  difficulty: DifficultySchema,
  interviewerTone: z.enum(["supportive", "neutral", "challenging"]),
  questionCount: z.number().int().positive(),
  currentQuestionIndex: z.number().int().min(0),
  durationMinutes: z.number().int().positive(),
  elapsedSeconds: z.number().int().min(0),
  overallScore: z.number().min(0).max(100).nullable(),
  startedAt: IsoDateTimeSchema,
  completedAt: IsoDateTimeSchema.nullable(),
  currentQuestion: QuestionSchema.nullable(),
  messages: z.array(InterviewMessageSchema).optional(),
  deadlineAt: IsoDateTimeSchema,
});
export type InterviewSession = z.infer<typeof InterviewSessionSchema>;

export const QuestionReviewSchema = z.object({
  questionId: z.string(),
  question: z.string(),
  answer: z.string(),
  turns: z.array(
    z.object({
      questionMessageId: z.string(),
      answerMessageId: z.string(),
      sequenceNo: z.number().int().positive(),
      isFollowUp: z.boolean(),
    }),
  ),
  score: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  idealAnswerPoints: z.array(z.string()),
  sources: z.array(KnowledgeSourceRefSchema),
});
export type QuestionReview = z.infer<typeof QuestionReviewSchema>;

export const ReportCompletionSchema = z.object({
  reason: z.enum(["all_questions", "manual", "timeout"]),
  answeredQuestions: z.number().int().min(0),
  totalQuestions: z.number().int().positive(),
});
export type ReportCompletion = z.infer<typeof ReportCompletionSchema>;

export const InterviewReportSchema = z
  .object({
    id: z.string(),
    sessionId: z.string(),
    roleName: z.string(),
    overallScore: z.number().min(0).max(100),
    level: z.enum(["待提升", "基础合格", "表现良好", "优秀"]),
    summary: z.string(),
    dimensions: z.array(DimensionSchema).length(5),
    strengths: z.array(z.string()),
    improvements: z.array(z.string()),
    actionPlan: z.array(z.string()),
    questionReviews: z.array(QuestionReviewSchema),
    generatedAt: IsoDateTimeSchema,
    provider: z.enum(["mock", "llm"]),
    completion: ReportCompletionSchema,
  })
  .superRefine((report, context) => {
    const keys = report.dimensions.map((dimension) => dimension.key);
    if (new Set(keys).size !== keys.length) {
      context.addIssue({
        code: "custom",
        path: ["dimensions"],
        message: "报告维度不能重复",
      });
    }
    const expected = DimensionKeySchema.options;
    if (!expected.every((key) => keys.includes(key))) {
      context.addIssue({
        code: "custom",
        path: ["dimensions"],
        message: "报告必须包含全部五个能力维度",
      });
    }
  });
export type InterviewReport = z.infer<typeof InterviewReportSchema>;

export const CreateInterviewRequestSchema = z.object({
  roleSlug: z.string().min(1),
  difficulty: DifficultySchema.default("mid"),
  mode: InterviewModeSchema.default("practice"),
  questionCount: z.number().int().min(3).max(10).default(5),
  durationMinutes: z.number().int().min(5).max(60).default(30),
  focusAreas: z.array(z.string()).max(5).default([]),
});
export type CreateInterviewRequest = z.input<
  typeof CreateInterviewRequestSchema
>;

export const SubmitAnswerRequestSchema = z.object({
  content: z.string().trim().min(2).max(5000),
  inputMode: InputModeSchema.default("text"),
  clientMessageId: z.uuid(),
});
export type SubmitAnswerRequest = z.input<typeof SubmitAnswerRequestSchema>;

export const SubmitAnswerResponseSchema = z.object({
  candidateMessage: InterviewMessageSchema,
  interviewerMessage: InterviewMessageSchema,
  currentQuestionIndex: z.number().int().min(0),
  isComplete: z.boolean(),
  progress: z.number().min(0).max(1),
  usedFollowUp: z.boolean(),
  nextQuestion: QuestionSchema.nullable(),
});
export type SubmitAnswerResponse = z.infer<
  typeof SubmitAnswerResponseSchema
>;

export const DashboardSchema = z.object({
  completedSessions: z.number().int().min(0),
  totalPracticeMinutes: z.number().int().min(0),
  averageScore: z.number().min(0).max(100),
  hasHistory: z.boolean(),
  scoreTrend: z.array(
    z.object({
      sessionId: z.string(),
      roleName: z.string(),
      score: z.number().min(0).max(100),
      completedAt: IsoDateTimeSchema,
    }),
  ),
  dimensionAverages: z.array(
    z.object({
      key: DimensionKeySchema,
      label: z.string(),
      score: z.number().min(0).max(100),
    }),
  ),
  recentSessions: z.array(InterviewSessionSchema),
  recommendedRoles: z.array(RoleSchema),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const LlmProviderSettingSchema = z.enum([
  "mock",
  "openai-compatible",
]);
export type LlmProviderSetting = z.infer<
  typeof LlmProviderSettingSchema
>;

export const LlmWireApiSchema = z.enum([
  "responses",
  "chat-completions",
]);
export type LlmWireApi = z.infer<typeof LlmWireApiSchema>;

export const ProviderSettingsSchema = z.object({
  provider: LlmProviderSettingSchema,
  wireApi: LlmWireApiSchema,
  baseUrl: z.string(),
  model: z.string(),
  maxTokens: z.number().int().positive(),
  timeoutMs: z.number().int().min(5000),
  speechLanguage: z.string(),
  hasApiKey: z.boolean(),
});
export type ProviderSettings = z.infer<typeof ProviderSettingsSchema>;

export const UpdateProviderSettingsSchema = z.object({
  provider: LlmProviderSettingSchema,
  wireApi: LlmWireApiSchema,
  baseUrl: z.url(),
  model: z.string().trim().min(1).max(120),
  maxTokens: z.number().int().min(128).max(8192),
  timeoutMs: z.number().int().min(5000).max(120000),
  speechLanguage: z.string().trim().min(2).max(32),
  apiKey: z
    .string()
    .trim()
    .min(8)
    .max(500)
    .regex(/^[^\r\n]+$/)
    .optional(),
  clearApiKey: z.boolean().default(false),
});
export type UpdateProviderSettings = z.input<
  typeof UpdateProviderSettingsSchema
>;

export const ProviderTestResultSchema = z.object({
  ok: z.boolean(),
  provider: LlmProviderSettingSchema,
  latencyMs: z.number().int().min(0),
  message: z.string(),
});
export type ProviderTestResult = z.infer<
  typeof ProviderTestResultSchema
>;

export const SaveProviderSettingsResponseSchema = z.object({
  settings: ProviderSettingsSchema,
  restartRequired: z.boolean(),
  message: z.string(),
});
export type SaveProviderSettingsResponse = z.infer<
  typeof SaveProviderSettingsResponseSchema
>;

export const AliyunNlsRegionSchema = z.enum([
  "cn-shanghai",
  "cn-beijing",
  "cn-shenzhen",
]);
export type AliyunNlsRegion = z.infer<typeof AliyunNlsRegionSchema>;

export const SpeechSettingsSchema = z.object({
  provider: z.literal("aliyun"),
  regionId: AliyunNlsRegionSchema,
  appKeyHint: z.string(),
  hasAppKey: z.boolean(),
  hasAccessKeyId: z.boolean(),
  hasAccessKeySecret: z.boolean(),
  configured: z.boolean(),
});
export type SpeechSettings = z.infer<typeof SpeechSettingsSchema>;

export const UpdateSpeechSettingsSchema = z.object({
  regionId: AliyunNlsRegionSchema.default("cn-shanghai"),
  appKey: z.string().trim().min(1).max(128).optional(),
  accessKeyId: z.string().trim().min(8).max(128).optional(),
  accessKeySecret: z.string().trim().min(8).max(256).optional(),
  clearCredentials: z.boolean().default(false),
});
export type UpdateSpeechSettings = z.input<
  typeof UpdateSpeechSettingsSchema
>;

export const SaveSpeechSettingsResponseSchema = z.object({
  settings: SpeechSettingsSchema,
  restartRequired: z.boolean(),
  message: z.string(),
});
export type SaveSpeechSettingsResponse = z.infer<
  typeof SaveSpeechSettingsResponseSchema
>;

export const SpeechTestResultSchema = z.object({
  ok: z.boolean(),
  provider: z.literal("aliyun"),
  latencyMs: z.number().int().min(0),
  message: z.string(),
});
export type SpeechTestResult = z.infer<typeof SpeechTestResultSchema>;

export const SpeechTranscriptionSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  provider: z.literal("aliyun"),
  durationMs: z.number().int().min(0).max(60_000),
  taskId: z.string().nullable(),
});
export type SpeechTranscription = z.infer<
  typeof SpeechTranscriptionSchema
>;
