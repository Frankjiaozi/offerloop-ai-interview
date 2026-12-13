import type { KnowledgeSnippet } from "@/contracts/knowledge";
import type { AppDatabase } from "@/server/db/client";

interface KnowledgeRow {
  id: string;
  role_id: string;
  title: string;
  source: string;
  content: string;
}

function tokenize(text: string) {
  const normalized = text.toLowerCase();
  const ascii = normalized.match(/[a-z0-9_+#.-]{2,}/g) ?? [];
  const chineseRuns = normalized.match(/[\u4e00-\u9fff]+/g) ?? [];
  const bigrams = chineseRuns.flatMap((run) => {
    if (run.length < 2) {
      return [run];
    }
    return Array.from({ length: run.length - 1 }, (_, index) =>
      run.slice(index, index + 2),
    );
  });
  return [...ascii, ...bigrams];
}

export function retrieveKnowledge(
  db: AppDatabase,
  roleId: string,
  query: string,
  limit = 3,
): KnowledgeSnippet[] {
  const rows = db
    .prepare(
      "SELECT id, role_id, title, source, content FROM knowledge_sources WHERE role_id = ?",
    )
    .all(roleId) as unknown as KnowledgeRow[];

  const queryTokens = new Set(tokenize(query));
  const ranked = rows.map((row) => {
    const titleTokens = tokenize(row.title);
    const contentTokens = tokenize(`${row.title} ${row.content}`);
    const titleMatches = titleTokens.filter((token) => queryTokens.has(token)).length;
    const contentMatches = contentTokens.filter((token) => queryTokens.has(token)).length;
    const frequency = new Map<string, number>();
    for (const token of contentTokens) {
      frequency.set(token, (frequency.get(token) ?? 0) + 1);
    }
    const weighted = Array.from(queryTokens).reduce(
      (score, token) => score + (frequency.get(token) ?? 0),
      0,
    );
    return {
      row,
      score: titleMatches * 3 + contentMatches + weighted * 0.1,
    };
  });

  ranked.sort(
    (a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id),
  );
  const positives = ranked.filter((item) => item.score > 0);

  return positives.slice(0, limit).map(({ row, score }) => ({
    id: row.id,
    roleId: row.role_id,
    title: row.title,
    source: row.source,
    content: row.content,
    score: Math.round(score * 100) / 100,
  }));
}
