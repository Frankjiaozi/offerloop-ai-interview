import type { CreateInterviewRequest } from "@/contracts/interview";
import type { Question } from "@/contracts/role";

const difficultyRank = {
  junior: 0,
  mid: 1,
  senior: 2,
} as const;

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export function normalizeCreateRequest(input: CreateInterviewRequest) {
  return {
    roleSlug: input.roleSlug,
    difficulty: input.difficulty ?? "mid",
    mode: input.mode ?? "practice",
    questionCount: input.questionCount ?? 5,
    durationMinutes: input.durationMinutes ?? 30,
    focusAreas: input.focusAreas ?? [],
    materials: input.materials ?? [],
  } as const;
}

export type NormalizedCreateRequest = ReturnType<
  typeof normalizeCreateRequest
>;

export function chooseQuestions(
  questions: Question[],
  request: NormalizedCreateRequest,
) {
  const focus = request.focusAreas.map((area) => area.toLowerCase());
  const buckets = new Map<number, Question[]>();
  for (const question of questions) {
    const searchable =
      `${question.prompt}${question.intent}${question.referencePoints.join("")}`
        .toLowerCase();
    const focusMatches = focus.filter((area) => searchable.includes(area)).length;
    const rank =
      Math.min(focusMatches, 2) * 4 +
      (question.difficulty === request.difficulty
        ? 2
        : difficultyRank[question.difficulty]);
    const bucket = buckets.get(rank) ?? [];
    bucket.push(question);
    buckets.set(rank, bucket);
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => right - left)
    .flatMap(([, bucket]) => shuffled(bucket))
    .slice(0, request.questionCount);
}

export function toneFor(
  mode: "practice" | "stress",
  difficulty: "junior" | "mid" | "senior",
) {
  if (mode === "stress" || difficulty === "senior") {
    return "challenging" as const;
  }
  if (difficulty === "junior") {
    return "supportive" as const;
  }
  return "neutral" as const;
}
