import type { KnowledgeSnippet } from "@/contracts/knowledge";
import type { AppDatabase } from "@/server/db/client";

interface KnowledgeRow {
  id: string;
  role_id: string;
  title: string;
  source: string;
  content: string;
}

interface PreparedDocument {
  row: KnowledgeRow;
  termFrequencies: Map<string, number>;
  length: number;
}

const ASCII_TOKEN_PATTERN = /[a-z0-9_+#.-]{2,}/g;
const CJK_RUN_PATTERN = /[\u4e00-\u9fff]+/g;

const BM25_K1 = 1.2;
const BM25_B = 0.75;
/** 标题中的词按三倍词频计入文档长度与 BM25 打分。 */
const TITLE_WEIGHT = 3;
/** 只保留分数不低于最高分 15% 的结果，过滤长回答带来的弱相关片段。 */
const RELATIVE_SCORE_CUTOFF = 0.15;

const ASCII_STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "he",
  "her",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "me",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "she",
  "should",
  "so",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "to",
  "too",
  "us",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

// 中文按二元字切分；这里过滤明显只承担连接/疑问功能的二元词。
const CJK_STOPWORDS = new Set([
  "什么",
  "怎么",
  "怎样",
  "如何",
  "为何",
  "为什",
  "是否",
  "能否",
  "哪些",
  "哪个",
  "哪里",
  "多少",
  "可以",
  "应该",
  "需要",
  "一个",
  "一种",
  "一些",
  "这个",
  "那个",
  "这些",
  "那些",
  "我们",
  "你们",
  "他们",
  "以及",
  "或者",
  "如果",
  "因为",
  "所以",
  "但是",
  "不过",
  "然后",
  "还是",
  "就是",
  "不是",
  "没有",
  "进行",
  "关于",
  "对于",
  "通过",
  "时候",
  "之后",
  "之前",
  "其中",
  "包括",
  "比如",
  "例如",
  "一下",
  "一样",
  "能够",
  "不会",
  "不能",
  "不要",
  "同一",
  "拿到",
  "的",
  "了",
  "吗",
  "呢",
  "吧",
  "啊",
  "和",
  "与",
  "及",
  "或",
  "在",
  "是",
  "有",
  "就",
  "也",
  "都",
  "还",
  "而",
  "但",
  "并",
  "被",
  "把",
  "让",
  "给",
  "对",
  "于",
  "为",
  "个",
  "这",
  "那",
  "哪",
  "些",
  "我",
  "你",
  "他",
  "她",
  "它",
  "们",
  "之",
  "其",
  "以",
  "所",
  "可",
  "能",
  "要",
  "会",
  "将",
  "已",
]);

// Phase 1 的小型别名表：常见错别字修复与缩写展开，只作用于查询，
// 不改变知识原文。后续根据评估结果扩展。
const QUERY_TOKEN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  sprint: ["spring"],
  setstate: ["状态", "更新"],
  卡屯: ["卡顿"],
  超买: ["超卖"],
  结钩: ["结构"],
  侧试: ["测试"],
  定们: ["定位"],
  之合: ["之和"],
};

function tokenize(text: string): string[] {
  const normalized = text.toLowerCase();
  const ascii = (normalized.match(ASCII_TOKEN_PATTERN) ?? []).filter(
    (token) => !ASCII_STOPWORDS.has(token),
  );
  const chineseRuns = normalized.match(CJK_RUN_PATTERN) ?? [];
  const bigrams = chineseRuns.flatMap((run) => {
    if (run.length < 2) {
      return CJK_STOPWORDS.has(run) ? [] : [run];
    }
    return Array.from({ length: run.length - 1 }, (_, index) =>
      run.slice(index, index + 2),
    ).filter((gram) => !CJK_STOPWORDS.has(gram));
  });
  return [...ascii, ...bigrams];
}

function queryTerms(query: string): string[] {
  const terms = new Set<string>();
  for (const token of tokenize(query)) {
    terms.add(token);
    for (const alias of QUERY_TOKEN_ALIASES[token] ?? []) {
      terms.add(alias);
    }
  }
  return [...terms];
}

function prepareDocuments(rows: KnowledgeRow[]): PreparedDocument[] {
  return rows.map((row) => {
    const titleTokens = tokenize(row.title);
    const contentTokens = tokenize(row.content);
    const termFrequencies = new Map<string, number>();

    for (const token of titleTokens) {
      termFrequencies.set(
        token,
        (termFrequencies.get(token) ?? 0) + TITLE_WEIGHT,
      );
    }
    for (const token of contentTokens) {
      termFrequencies.set(token, (termFrequencies.get(token) ?? 0) + 1);
    }

    return {
      row,
      termFrequencies,
      length: titleTokens.length * TITLE_WEIGHT + contentTokens.length,
    };
  });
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
  if (rows.length === 0) {
    return [];
  }

  const terms = queryTerms(query);
  if (terms.length === 0) {
    return [];
  }

  const documents = prepareDocuments(rows);
  const documentCount = documents.length;
  const averageLength =
    documents.reduce((total, document) => total + document.length, 0) /
    documentCount;

  const inverseDocumentFrequency = new Map<string, number>();
  for (const term of terms) {
    let frequency = 0;
    for (const document of documents) {
      if (document.termFrequencies.has(term)) {
        frequency += 1;
      }
    }
    const idf = Math.log(
      1 + (documentCount - frequency + 0.5) / (frequency + 0.5),
    );
    inverseDocumentFrequency.set(term, idf);
  }

  // 长查询至少命中两个有效词，避免单个常见词把无关章节带进上下文；
  // 短查询仍允许单词命中，保留搜索框的宽匹配行为。
  const requiredMatchedTerms = terms.length >= 4 ? 2 : 1;

  const ranked = documents.map((document) => {
    let score = 0;
    let matchedTerms = 0;
    for (const term of terms) {
      const termFrequency = document.termFrequencies.get(term);
      if (!termFrequency) {
        continue;
      }
      matchedTerms += 1;
      const idf = inverseDocumentFrequency.get(term) ?? 0;
      const lengthNormalization =
        BM25_K1 *
        (1 - BM25_B + (BM25_B * document.length) / averageLength);
      score +=
        (idf * termFrequency * (BM25_K1 + 1)) /
        (termFrequency + lengthNormalization);
    }
    return {
      row: document.row,
      score,
      matchedTerms,
    };
  });

  ranked.sort(
    (a, b) => b.score - a.score || a.row.id.localeCompare(b.row.id),
  );

  const eligible = ranked.filter(
    (item) => item.score > 0 && item.matchedTerms >= requiredMatchedTerms,
  );
  if (eligible.length === 0) {
    return [];
  }
  const cutoff = eligible[0].score * RELATIVE_SCORE_CUTOFF;

  return eligible
    .filter((item) => item.score >= cutoff)
    .slice(0, limit)
    .map(({ row, score }) => ({
      id: row.id,
      roleId: row.role_id,
      title: row.title,
      source: row.source,
      content: row.content,
      score: Math.round(score * 100) / 100,
    }));
}
