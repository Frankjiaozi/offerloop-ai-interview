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
import { interviewApi } from "@/lib/api/interview";
import { knowledgeApi } from "@/lib/api/knowledge";
import { isImeComposing } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { RoleIcon } from "@/components/role-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const starterQueries = [
  "Spring 事务为什么会失效",
  "React 性能优化从哪里开始",
  "动态规划如何设计状态",
  "接口偶发失败如何排查",
];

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
    <AppShell>
      <div className="page-container rise-in">
        <div className="page-header">
          <div>
            <span className="page-eyebrow">
              <BookOpenText size={12} />
              Local knowledge
            </span>
            <h1 className="page-title">岗位知识库</h1>
            <p className="page-subtitle">
              AI 面试官的追问和评估会检索这些本地材料。你可以直接搜索，验证系统到底依据
              哪些岗位知识给出反馈。
            </p>
          </div>
          <Badge tone="accent">
            <Sparkles size={12} />
            RAG 可追溯
          </Badge>
        </div>

        <section className="panel p-5">
          <div className="flex flex-wrap gap-2">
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
                  "chip cursor-pointer",
                  role.slug === roleSlug && "accent",
                )}
                aria-pressed={role.slug === roleSlug}
              >
                <RoleIcon name={role.icon} size={13} />
                {role.shortName}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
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
                className="text-input pl-10"
                placeholder="输入一个问题或技术关键词"
              />
            </div>
            <Button onClick={() => search()} disabled={loading}>
              {loading ? <span className="spinner" /> : <Search size={16} />}
              {loading ? "检索中" : "检索知识"}
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              试试
            </span>
            {starterQueries.map((item) => (
              <button
                type="button"
                className="chip cursor-pointer hover:border-[var(--accent)]"
                key={item}
                onClick={() => void search(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {selectedRole && (
          <section className="panel-strong mt-5 p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="role-icon">
                <RoleIcon name={selectedRole.icon} size={22} />
              </div>
              <div className="flex-1">
                <h2 className="font-display text-xl font-bold">
                  {selectedRole.name}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                  {selectedRole.description}
                </p>
              </div>
              <div className="chip-row">
                {selectedRole.competencies.slice(0, 4).map((item) => (
                  <Badge key={item}>{item}</Badge>
                ))}
              </div>
            </div>
          </section>
        )}

        <div className="section-heading">
          <div>
            <h2>检索结果</h2>
            <p>
              {searched
                ? `找到 ${results.length} 个相关片段，按相关度排序。`
                : "输入问题后，这里会显示命中的本地知识片段。"}
            </p>
          </div>
        </div>

        <section>
          {loading ? (
            <div className="panel p-8 text-center text-sm text-[var(--muted)]">
              正在检索岗位知识……
            </div>
          ) : results.length ? (
            results.map((result) => (
              <article className="panel knowledge-result" key={result.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3>{result.title}</h3>
                  <Badge tone="accent">
                    <FileText size={12} />
                    {result.source}
                  </Badge>
                </div>
                <p>{result.content}</p>
                <div className="mt-3 text-[10px] font-bold text-[var(--muted)]">
                  匹配度 {result.score.toFixed(2)}
                </div>
              </article>
            ))
          ) : searched ? (
            <div className="panel empty-state">
              <div>
                <BookOpenText
                  size={25}
                  className="mx-auto text-[var(--muted)]"
                />
                <h3>没有找到相关片段</h3>
                <p>换一个更具体的技术关键词，或切换到对应岗位再试。</p>
              </div>
            </div>
          ) : (
            <div className="panel empty-state">
              <div>
                <Search
                  size={25}
                  className="mx-auto text-[var(--accent)]"
                />
                <h3>从一次真实检索开始</h3>
                <p>例如输入“联合索引最左前缀”或点击上方推荐问题。</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
