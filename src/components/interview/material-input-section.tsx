"use client";

import {
  FileText,
  FolderOpen,
  Info,
  Target,
  Trash2,
} from "lucide-react";
import type { MaterialKind } from "@/contracts/knowledge";
import type { MaterialDraftsController } from "@/components/interview/use-material-drafts";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  MATERIAL_DRAFT_DEFINITIONS,
  MATERIAL_KIND_ORDER,
} from "@/lib/material-drafts";

const materialIcons: Record<MaterialKind, typeof FileText> = {
  resume: FileText,
  jd: Target,
  project: FolderOpen,
};

interface MaterialInputSectionProps {
  controller: MaterialDraftsController;
  disabled?: boolean;
}

export function MaterialInputSection({
  controller,
  disabled = false,
}: MaterialInputSectionProps) {
  function handleClear() {
    if (
      controller.hasDrafts &&
      !window.confirm("确认清空简历、JD 和项目材料草稿？")
    ) {
      return;
    }
    controller.clear();
  }

  return (
    <section
      className="panel form-section material-panel"
      aria-labelledby="materials-heading"
    >
      <div className="material-panel-header">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="form-label mb-0" id="materials-heading">
              个性化材料
            </h2>
            <span className="chip accent">可选</span>
          </div>
          <p>
            系统会结合岗位公共知识和你填写的材料生成追问与评分。填写时草稿仅保存在当前浏览器，创建面试后会随本场面试保存。
          </p>
        </div>
        <div className="material-panel-actions">
          <span className="material-filled-count">
            {controller.filledCount}/3 已填写
          </span>
          <Button
            variant="ghost"
            className="material-clear-button"
            onClick={handleClear}
            disabled={disabled || !controller.hasDrafts}
          >
            <Trash2 size={14} />
            清空材料
          </Button>
        </div>
      </div>

      <div className="material-grid">
        {MATERIAL_KIND_ORDER.map((kind) => {
          const definition = MATERIAL_DRAFT_DEFINITIONS[kind];
          const draft = controller.drafts[kind];
          const invalid = controller.invalidKinds.includes(kind);
          const filled = draft.content.trim().length > 0;
          const Icon = materialIcons[kind];
          const titleId = `material-${kind}-title`;
          const contentId = `material-${kind}-content`;
          const errorId = `material-${kind}-error`;

          return (
            <article
              className={cn(
                "material-card",
                filled && "filled",
                invalid && "invalid",
              )}
              data-material-kind={kind}
              key={kind}
            >
              <div className="material-card-heading">
                <span className="material-icon">
                  <Icon size={17} />
                </span>
                <div>
                  <h3>{definition.label}</h3>
                  <p>{definition.description}</p>
                </div>
                <span className={cn("material-state", filled && "filled")}>
                  {filled ? "已填写" : "未填写"}
                </span>
              </div>

              <label className="material-field-label" htmlFor={titleId}>
                标题
              </label>
              <input
                className="text-input"
                id={titleId}
                value={draft.title}
                maxLength={60}
                autoComplete="off"
                placeholder={definition.titlePlaceholder}
                aria-invalid={invalid}
                aria-describedby={invalid ? errorId : undefined}
                disabled={disabled}
                onChange={(event) =>
                  controller.updateDraft(kind, { title: event.target.value })
                }
              />

              <div className="material-field-row">
                <label className="material-field-label" htmlFor={contentId}>
                  正文
                </label>
                <span>{draft.content.length}/20000</span>
              </div>
              <textarea
                className="text-area material-textarea"
                id={contentId}
                value={draft.content}
                maxLength={20000}
                placeholder={definition.contentPlaceholder}
                aria-invalid={invalid}
                aria-describedby={invalid ? errorId : undefined}
                disabled={disabled}
                onChange={(event) =>
                  controller.updateDraft(kind, { content: event.target.value })
                }
              />

              {invalid && (
                <p className="material-error" id={errorId}>
                  填写正文时，请同时填写材料标题。
                </p>
              )}
              {!invalid && draft.title.trim() && !filled && (
                <p className="material-hint">
                  填写正文后，这项材料才会随创建请求提交。
                </p>
              )}
            </article>
          );
        })}
      </div>

      <p className="material-privacy">
        <Info size={14} />
        草稿仅保存在当前浏览器，不会在创建面试前上传；点击“清空材料”可以删除。
      </p>
    </section>
  );
}
