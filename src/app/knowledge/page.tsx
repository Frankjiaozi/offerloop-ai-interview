"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpenText,
  FileText,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { KnowledgeSnippet } from "@/contracts/knowledge";
import type { Role } from "@/contracts/role";
import { RoleIcon } from "@/components/role-icon";
import { Button } from "@/components/ui/button";
import { interviewApi } from "@/lib/api/interview";
import { knowledgeApi } from "@/lib/api/knowledge";
import { isImeComposing } from "@/lib/keyboard";
import { cn } from "@/lib/utils";

const starterQueries = [
  "Spring 事务为什么会失效",
  "React 性能优化从哪里开始",
  "动态规划如何设计状态",
  "接口偶发失败如何排查",
];

function formatKnowledgeContent(content: string) {
  return content
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/^#+\s*/gm, "")
    .trim();
}

export default function KnowledgePage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [roleSlug, setRoleSlug] = useState("java-backend");
  const [query, setQuery] = useState("Spring 事务为什么会失效");
  const [results, setResults] = useState<KnowledgeSnippet[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const requestSequence = useRef(0);

  useEffect(() => {
    interviewApi
      .roles()
      .then(setRoles)
      .catch((error: Error) => toast.error(error.message));
  }, []);

  async function search(nextQuery = query) {
    if (!nextQuery.trim()) return;
    setQuery(nextQuery);
    setLoading(true);
    const requestId = requestSequence.current + 1;
    requestSequence.current = requestId;
    const requestedRole = roleSlug;
    const requestedQuery = nextQuery;
    try {
      const nextResults = await knowledgeApi.searchKnowledge(
        requestedRole,
        requestedQuery,
      );
      if (requestSequence.current === requestId) {
        setResults(nextResults);
        setSearched(true);
      }
    } catch (error) {
      if (requestSequence.current === requestId) {
        toast.error(error instanceof Error ? error.message : "检索失败");
      }
    } finally {
      if (requestSequence.current === requestId) {
        setLoading(false);
      }
    }
  }

  const selectedRole = roles.find((role) => role.slug === roleSlug);

  return (
    <div className="page-container rise-in workspace-page knowledge-page">
      <header className="workspace-page-heading">
        <div>
          <span className="workspace-kicker">
            <BookOpenText size={13} />
            LOCAL KNOWLEDGE
          </span>
          <h1>岗位知识库</h1>
          <p>
            AI 面试官的追问和评估会检索这些本地材料。你可以直接搜索，
            验证系统到底依据哪些岗位知识给出反馈。
          </p>
        </div>
        <span className="workspace-state-pill">
          <Sparkles size={14} />
          RAG 可追溯
        </span>
      </header>

      <div className="knowledge-layout">
        <aside className="knowledge-controls">
          <section className="knowledge-search-card">
            <div className="knowledge-card-heading">
              <span>01</span>
              <div>
                <h2>选择岗位</h2>
                <p>检索会严格限制在所选岗位的资料范围内。</p>
              </div>
            </div>

            <div className="knowledge-role-list" role="group" aria-label="选择岗位">
              {roles.map((role) => (
                <button
                  type="button"
                  key={role.id}
                  onClick={() => {
                    requestSequence.current += 1;
                    setLoading(false);
                    setRoleSlug(role.slug);
                    setSearched(false);
                    setResults([]);
                  }}
                  className={cn(
                    role.slug === roleSlug && "selected",
                  )}
                  aria-pressed={role.slug === roleSlug}
                >
                  <RoleIcon name={role.icon} size={16} />
                  <span>{role.shortName}</span>
                </button>
              ))}
            </div>

            <div className="knowledge-card-divider" />

            <div className="knowledge-card-heading">
              <span>02</span>
              <div>
                <h2>输入问题</h2>
                <p>支持技术关键词和自然语言问题。</p>
              </div>
            </div>

            <div className="knowledge-search-box">
              <Search size={17} aria-hidden="true" />
              <input
                value={query}
                maxLength={1000}
                aria-label="知识库检索问题"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !isImeComposing(event)) {
                    void search();
                  }
                }}
                placeholder="输入一个问题或技术关键词"
              />
            </div>
            <Button
              className="knowledge-search-button"
              onClick={() => search()}
              disabled={loading}
            >
              {loading ? <span className="spinner" /> : <Search size={16} />}
              {loading ? "检索中" : "检索知识"}
            </Button>

            <div className="knowledge-starters">
              <span>可以试试</span>
              <div>
                {starterQueries.map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => void search(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {selectedRole && (
            <section className="knowledge-role-card">
              <div className="knowledge-role-icon">
                <RoleIcon name={selectedRole.icon} size={20} />
              </div>
              <div>
                <span>当前岗位</span>
                <h3>{selectedRole.name}</h3>
                <p>{selectedRole.description}</p>
              </div>
              <div className="knowledge-role-tags">
                {selectedRole.competencies.slice(0, 4).map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </section>
          )}
        </aside>

        <section className="knowledge-results-panel" aria-live="polite">
          <header className="knowledge-results-heading">
            <div>
              <span>RETRIEVAL RESULT</span>
              <h2>检索结果</h2>
              <p>
                {searched
                  ? `找到 ${results.length} 个相关片段，按相关度排序。`
                  : "输入问题后，这里会显示命中的本地知识片段。"}
              </p>
            </div>
            {selectedRole && (
              <div className="knowledge-scope">
                <RoleIcon name={selectedRole.icon} size={15} />
                {selectedRole.shortName}
              </div>
            )}
          </header>

          <div className="knowledge-results-body">
            {loading ? (
              <div className="knowledge-loading">
                <span className="spinner" />
                正在检索岗位知识……
              </div>
            ) : results.length ? (
              results.map((result, index) => {
                const scoreWidth = Math.min(100, Math.max(12, result.score * 12));
                return (
                  <article className="knowledge-result-card" key={result.id}>
                    <div className="knowledge-result-topline">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <span>
                        <FileText size={13} />
                        {result.source}
                      </span>
                    </div>
                    <h3>{result.title}</h3>
                    <p>{formatKnowledgeContent(result.content)}</p>
                    <div className="knowledge-score">
                      <span>相关度</span>
                      <i>
                        <b style={{ width: `${scoreWidth}%` }} />
                      </i>
                      <strong>{result.score.toFixed(2)}</strong>
                    </div>
                  </article>
                );
              })
            ) : searched ? (
              <div className="knowledge-empty">
                <BookOpenText size={27} />
                <h3>没有找到相关片段</h3>
                <p>换一个更具体的技术关键词，或切换到对应岗位再试。</p>
              </div>
            ) : (
              <div className="knowledge-empty">
                <Search size={27} />
                <h3>从一次真实检索开始</h3>
                <p>例如输入“联合索引最左前缀”或点击左侧推荐问题。</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
