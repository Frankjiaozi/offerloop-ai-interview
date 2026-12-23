"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  CheckCircle2,
  FileUp,
  FileText,
  FolderOpen,
  Info,
  LoaderCircle,
  Target,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import type { MaterialKind } from "@/contracts/knowledge";
import type { MaterialDraftsController } from "@/components/interview/use-material-drafts";
import { Button } from "@/components/ui/button";
import {
  getResumeImportFileError,
  materialsApi,
} from "@/lib/api/materials";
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  function handleClear() {
    if (
      controller.hasDrafts &&
      !window.confirm("确认清空简历、JD 和项目材料草稿？")
    ) {
      return;
    }
    controller.clear();
    setImportFeedback(null);
  }

  async function importResume(file: File) {
    if (disabled || importing) return;
    const validationError = getResumeImportFileError(file);
    if (validationError) {
      setImportFeedback({ ok: false, message: validationError });
      return;
    }

    setImporting(true);
    setImportFeedback(null);
    try {
      const result = await materialsApi.importResume(file);
      controller.updateDraft("resume", {
        title: result.material.title,
        content: result.material.content,
      });
      const formatDetail =
        result.meta.format === "pdf"
          ? `PDF · ${result.meta.pageCount} 页`
          : "DOCX";
      setImportFeedback({
        ok: true,
        message: `已从 ${result.meta.fileName} 导入 · ${formatDetail} · ${result.meta.characterCount} 字符`,
      });
    } catch (error) {
      setImportFeedback({
        ok: false,
        message:
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : "简历文件导入失败，请稍后重试。",
      });
    } finally {
      setImporting(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) void importResume(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!disabled && !importing) setDragActive(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files[0];
    if (file) void importResume(file);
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
            系统会结合岗位知识与你填写的材料生成追问和评分，创建面试后随本场保存。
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

              {kind === "resume" && (
                <>
                  <div
                    className={cn(
                      "material-import-control",
                      dragActive && "dragging",
                      importing && "loading",
                    )}
                    onDragEnter={handleDragOver}
                    onDragOver={handleDragOver}
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null,
                        )
                      ) {
                        setDragActive(false);
                      }
                    }}
                    onDrop={handleDrop}
                  >
                    <div className="material-import-copy">
                      {importing ? (
                        <LoaderCircle size={16} className="animate-spin" />
                      ) : (
                        <FileUp size={16} />
                      )}
                      <span>
                        <strong>
                          {importing
                            ? "正在解析简历……"
                            : "导入 PDF / DOCX 简历"}
                        </strong>
                        <small>
                          点击选择或拖拽文件，最大 10 MB，PDF 不超过 30 页
                        </small>
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={disabled || importing}
                    >
                      {draft.content ? "替换文件" : "选择文件"}
                    </Button>
                    <input
                      ref={fileInputRef}
                      className="sr-only"
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      aria-label="选择简历文件"
                      disabled={disabled || importing}
                      onChange={handleFileChange}
                    />
                  </div>
                  {importFeedback && (
                    <p
                      className={cn(
                        "material-import-feedback",
                        importFeedback.ok ? "success" : "error",
                      )}
                      role={importFeedback.ok ? "status" : "alert"}
                    >
                      {importFeedback.ok ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <TriangleAlert size={14} />
                      )}
                      <span>{importFeedback.message}</span>
                    </p>
                  )}
                </>
              )}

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
        手填草稿只保存在当前浏览器；导入的简历文件仅发送到本机服务端解析，原始文件不会保存。
      </p>
    </section>
  );
}
