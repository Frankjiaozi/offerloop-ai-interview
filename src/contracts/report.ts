import { z } from "zod";
import {
  DimensionKeySchema,
  IsoDateTimeSchema,
} from "./common";
import { KnowledgeSourceRefSchema } from "./knowledge";

export const DimensionSchema = z.object({
  key: DimensionKeySchema,
  label: z.string(),
  score: z.number().min(0).max(100),
  feedback: z.string(),
});
export type Dimension = z.infer<typeof DimensionSchema>;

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
