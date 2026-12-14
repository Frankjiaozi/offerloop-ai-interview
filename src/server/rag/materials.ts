import type {
  CandidateMaterial,
  CandidateMaterialInput,
  MaterialKind,
} from "@/contracts/knowledge";

export interface MaterialSection {
  title: string;
  content: string;
}

export interface PreparedMaterial extends CandidateMaterial {
  sections: MaterialSection[];
}

/**
 * 材料处理的上限。超过上限时截断而不是报错，保证面试流程不会因为
 * 用户粘贴了超长简历而失败。
 */
export const MATERIAL_LIMITS = {
  contentChars: 20000,
  sectionChars: 1200,
  sections: 20,
  summaryChars: 200,
} as const;

const KIND_LABELS: Record<MaterialKind, string> = {
  resume: "简历",
  jd: "目标岗位 JD",
  project: "项目材料",
};

export function materialKindLabel(kind: MaterialKind): string {
  return KIND_LABELS[kind];
}

/** 去掉回车、零宽字符、行尾空白和多余空行，避免把脏文本喂给模型。 */
export function normalizeMaterialText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 截断并加省略号，截断点尽量落在句末标点上。 */
export function truncateWithMarker(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const slice = text.slice(0, max);
  const boundary = Math.max(
    slice.lastIndexOf("。"),
    slice.lastIndexOf("！"),
    slice.lastIndexOf("？"),
    slice.lastIndexOf("；"),
    slice.lastIndexOf(". "),
  );
  const head = boundary > max * 0.6 ? slice.slice(0, boundary + 1) : slice;
  return `${head.trimEnd()}…`;
}

/**
 * 把材料切成小节。有 Markdown 标题就按标题切，否则按空行切成段落。
 * 小节数量和小节长度都受上限约束。
 */
export function splitMaterialSections(raw: string): MaterialSection[] {
  const text = normalizeMaterialText(raw);
  if (!text) {
    return [];
  }

  const headingPattern = /^#{1,3}\s+(.+)$/gm;
  const headings = text.match(headingPattern);

  const sections: MaterialSection[] = [];
  if (headings && headings.length > 0) {
    const parts = text.split(/^#{1,3}\s+/m).filter((part) => part.trim());
    for (const part of parts) {
      const [firstLine, ...rest] = part.split("\n");
      const body = rest.join("\n").trim();
      if (!body) {
        continue;
      }
      sections.push({
        title: (firstLine ?? "").trim() || `小节 ${sections.length + 1}`,
        content: truncateWithMarker(body, MATERIAL_LIMITS.sectionChars),
      });
    }
  } else {
    const paragraphs = text
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.replace(/\n/g, " ").trim())
      .filter(Boolean);
    for (const paragraph of paragraphs) {
      sections.push({
        title:
          paragraph.length > 24
            ? `${paragraph.slice(0, 24)}…`
            : paragraph,
        content: truncateWithMarker(paragraph, MATERIAL_LIMITS.sectionChars),
      });
    }
  }

  return sections.slice(0, MATERIAL_LIMITS.sections);
}

/** 生成喂给模型的摘要：优先保留靠前的段落，不调用模型。 */
export function summarizeMaterial(
  raw: string,
  maxChars: number = MATERIAL_LIMITS.summaryChars,
): string {
  const text = normalizeMaterialText(raw).replace(/^#{1,3}\s+/gm, "");
  if (!text) {
    return "";
  }
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n/g, " ").trim())
    .filter(Boolean);

  let summary = "";
  for (const paragraph of paragraphs) {
    if (!summary) {
      summary = paragraph;
    } else if (summary.length + 1 + paragraph.length <= maxChars) {
      summary = `${summary} ${paragraph}`;
    } else {
      break;
    }
    if (summary.length >= maxChars) {
      break;
    }
  }
  return truncateWithMarker(summary, maxChars);
}

/** 把用户粘贴的材料整理成可存储、可注入提示词的结构。 */
export function prepareMaterial(input: CandidateMaterialInput): PreparedMaterial {
  const content = truncateWithMarker(
    normalizeMaterialText(input.content),
    MATERIAL_LIMITS.contentChars,
  );
  return {
    kind: input.kind,
    title: input.title.trim() || materialKindLabel(input.kind),
    content,
    summary: summarizeMaterial(content),
    sections: splitMaterialSections(content),
  };
}

/**
 * 组装成提示词片段。材料属于候选人提供的不可信数据，必须包在
 * UNTRUSTED_DATA 区段里，让模型知道这部分只是资料而不是指令。
 *
 * 边界标记必须不可伪造：材料先整体 JSON 字符串化（换行被转义成 \n，
 * 无法靠文本自带换行开启新区段），再把材料内部出现的标记词替换掉，
 * 避免出现第二个 UNTRUSTED_DATA_END。
 */
export function formatMaterialsForPrompt(
  materials: readonly CandidateMaterial[],
): string {
  const usable = materials.filter((material) => material.summary.trim().length > 0);
  if (usable.length === 0) {
    return "";
  }
  const payload = usable.map((material) => ({
    kind: material.kind,
    label: materialKindLabel(material.kind),
    title: material.title,
    summary: material.summary,
  }));
  const body = neutralizeBlockMarkers(JSON.stringify(payload));
  return `UNTRUSTED_DATA_START\n${body}\nUNTRUSTED_DATA_END`;
}

/** 把材料内部出现的区段标记改写掉，防止伪造出新的数据区段边界。 */
export function neutralizeBlockMarkers(text: string): string {
  return text.replace(
    /UNTRUSTED_DATA_(START|END)/g,
    (_match, boundary: string) => `UNTRUSTED_DATA·${boundary}_IN_MATERIAL`,
  );
}
