import { z } from "zod";
import {
  CandidateMaterialsSchema,
  type CandidateMaterialInput,
  type MaterialKind,
} from "@/contracts/knowledge";

export const MATERIAL_DRAFT_STORAGE_KEY =
  "offerloop:interview-material-drafts:v1";

export const MATERIAL_KIND_ORDER = [
  "resume",
  "jd",
  "project",
] as const satisfies readonly MaterialKind[];

export interface MaterialDraft {
  title: string;
  content: string;
}

export type MaterialDraftMap = Record<MaterialKind, MaterialDraft>;

export interface MaterialDraftDefinition {
  label: string;
  description: string;
  titlePlaceholder: string;
  contentPlaceholder: string;
}

export const MATERIAL_DRAFT_DEFINITIONS: Record<
  MaterialKind,
  MaterialDraftDefinition
> = {
  resume: {
    label: "简历",
    description: "让面试官围绕你的真实项目、技术栈和经历追问。",
    titlePlaceholder: "例如：后端开发实习简历",
    contentPlaceholder:
      "粘贴简历正文。可以保留教育经历、项目经历、技术栈和成果。",
  },
  jd: {
    label: "目标 JD",
    description: "系统会结合岗位要求和你填写的 JD，调整追问重点和岗位匹配度评分。",
    titlePlaceholder: "例如：某公司 Java 后端校招 JD",
    contentPlaceholder:
      "粘贴目标岗位的职责、任职要求、技术栈和加分项。",
  },
  project: {
    label: "项目材料",
    description: "补充一个最希望被深挖的项目，建议写清背景、职责和结果。",
    titlePlaceholder: "例如：校园二手交易平台",
    contentPlaceholder:
      "说明项目背景、你的职责、关键取舍、技术难点、指标和最终结果。",
  },
};

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const MaterialDraftSchema = z.object({
  title: z.string().max(60),
  content: z.string().max(20000),
});

const StoredMaterialDraftsSchema = z.object({
  resume: MaterialDraftSchema.optional(),
  jd: MaterialDraftSchema.optional(),
  project: MaterialDraftSchema.optional(),
});

export function createEmptyMaterialDrafts(): MaterialDraftMap {
  return {
    resume: { title: "", content: "" },
    jd: { title: "", content: "" },
    project: { title: "", content: "" },
  };
}

export function isEmptyMaterialDraft(draft: MaterialDraft) {
  return draft.title.trim().length === 0 && draft.content.trim().length === 0;
}

export function hasAnyMaterialDraft(drafts: MaterialDraftMap) {
  return MATERIAL_KIND_ORDER.some((kind) => !isEmptyMaterialDraft(drafts[kind]));
}

export function isMaterialDraftInvalid(draft: MaterialDraft) {
  return draft.content.trim().length > 0 && draft.title.trim().length === 0;
}

export function getInvalidMaterialKinds(drafts: MaterialDraftMap) {
  return MATERIAL_KIND_ORDER.filter((kind) =>
    isMaterialDraftInvalid(drafts[kind]),
  );
}

export function getFilledMaterialCount(drafts: MaterialDraftMap) {
  return MATERIAL_KIND_ORDER.filter(
    (kind) => drafts[kind].content.trim().length > 0,
  ).length;
}

export function toCandidateMaterials(
  drafts: MaterialDraftMap,
): CandidateMaterialInput[] {
  const materials = MATERIAL_KIND_ORDER.flatMap((kind) => {
    const draft = drafts[kind];
    const title = draft.title.trim();
    const content = draft.content.trim();
    if (!title || !content) {
      return [];
    }
    return [{ kind, title, content }];
  });

  return CandidateMaterialsSchema.parse(materials);
}

export function getMaterialValidationMessage(drafts: MaterialDraftMap) {
  const invalidKinds = getInvalidMaterialKinds(drafts);
  if (invalidKinds.length === 0) {
    return null;
  }
  const labels = invalidKinds
    .map((kind) => MATERIAL_DRAFT_DEFINITIONS[kind].label)
    .join("、");
  return `${labels}已经填写正文，请同时填写标题。`;
}

export function parseMaterialDrafts(raw: string | null): MaterialDraftMap {
  const empty = createEmptyMaterialDrafts();
  if (!raw) {
    return empty;
  }

  try {
    const parsed = StoredMaterialDraftsSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return empty;
    }
    return {
      resume: parsed.data.resume ?? empty.resume,
      jd: parsed.data.jd ?? empty.jd,
      project: parsed.data.project ?? empty.project,
    };
  } catch {
    return empty;
  }
}

export function readMaterialDrafts(storage: StorageLike): MaterialDraftMap {
  try {
    return parseMaterialDrafts(
      storage.getItem(MATERIAL_DRAFT_STORAGE_KEY),
    );
  } catch {
    return createEmptyMaterialDrafts();
  }
}

export function persistMaterialDrafts(
  storage: StorageLike,
  drafts: MaterialDraftMap,
) {
  try {
    if (!hasAnyMaterialDraft(drafts)) {
      storage.removeItem(MATERIAL_DRAFT_STORAGE_KEY);
      return;
    }
    storage.setItem(MATERIAL_DRAFT_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Draft persistence is a convenience. Storage failures must not block
    // creating an interview or expose an error that the user cannot fix.
  }
}

export function clearMaterialDrafts(storage: StorageLike) {
  try {
    storage.removeItem(MATERIAL_DRAFT_STORAGE_KEY);
  } catch {
    // Clearing the in-memory form still succeeds when storage is unavailable.
  }
}
