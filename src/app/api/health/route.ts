import { getReadyDatabase } from "@/server/db/runtime";
import { handleApi } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handleApi(() => {
    const db = getReadyDatabase();
    const roleCount = db.prepare("SELECT COUNT(*) AS count FROM roles").get() as {
      count: number;
    };
    const questionCount = db
      .prepare("SELECT COUNT(*) AS count FROM questions")
      .get() as { count: number };
    return {
      status: "ok",
      database: "connected",
      roles: roleCount.count,
      questions: questionCount.count,
      llmProvider:
        process.env.LLM_PROVIDER === "openai-compatible" &&
        process.env.LLM_API_KEY
          ? "llm"
          : "mock",
      timestamp: new Date().toISOString(),
    };
  });
}
