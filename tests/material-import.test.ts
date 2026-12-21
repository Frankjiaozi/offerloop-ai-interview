import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MaterialImportResponseSchema } from "@/contracts/materials";
import {
  detectMaterialImportFormat,
  importResumeFile,
} from "@/server/rag/material-import";

// 由 pypdf 生成的极小加密 PDF（RC4-40，无密码无法打开），用于验证 PDF_ENCRYPTED。
const ENCRYPTED_PDF_BASE64 =
  "JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPGE0MWE4NWE4ZWQ+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMQovS2lkcyBbIDQgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA2MTIgNzkyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNSAwIG9iago8PAovViAxCi9SIDIKL0xlbmd0aCA0MAovUCA0Mjk0OTY3MjkyCi9GaWx0ZXIgL1N0YW5kYXJkCi9PIDxlNWE4ZDI2ODdiZDlkMGNmZjk0NmI3YWM1NWY1MTA4MWRjZjBkMTE2NTU0YzRiZmNiMGE1ZTQ0NmY2OWVhNDhhPgovVSA8NjRmY2RiNTg2NzAxOTVkZTRjZmIwYzc2YjhlZGMwOWNiOTRlN2QxMGMwMDk2N2IzNGUyNjYwZDZlNTUwNjc3ND4KPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAxNSAwMDAwMCBuIAowMDAwMDAwMDU5IDAwMDAwIG4gCjAwMDAwMDAxMTggMDAwMDAgbiAKMDAwMDAwMDE2NyAwMDAwMCBuIAowMDAwMDAwMjYxIDAwMDAwIG4gCnRyYWlsZXIKPDwKL1NpemUgNgovUm9vdCAzIDAgUgovSW5mbyAxIDAgUgovSUQgWyA8MzU2MTMxMzI2MjM3NjQzNzM4MzU2MTM2NjQzNTM1MzczNTM2Mzk2MjYyMzczMDY0MzIzNDMyMzI2MTM3MzAzOT4gPDM1NjEzMTMyNjIzNzY0MzczODM1NjEzNjY0MzUzNTM3MzUzNjM5NjI2MjM3MzA2NDMyMzQzMjMyNjEzNzMwMzk+IF0KL0VuY3J5cHQgNSAwIFIKPj4Kc3RhcnR4cmVmCjQ3NQolJUVPRgo=";

interface ZipInput {
  name: string;
  data: string | Buffer;
}

function buildZip(entries: ZipInput[]): Buffer {
  const chunks: Buffer[] = [];
  const centralDirectory: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, "utf8");
    const raw = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data, "utf8");
    const compressed = deflateRawSync(raw);
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);

    chunks.push(localHeader, nameBuffer, compressed);
    offset += 30 + nameBuffer.length + compressed.length;

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt32LE(offset - 30 - nameBuffer.length - compressed.length, 42);
    centralDirectory.push(Buffer.concat([centralHeader, nameBuffer]));
  }
  const directory = Buffer.concat(centralDirectory);
  const endOfCentralDirectory = Buffer.alloc(22);
  endOfCentralDirectory.writeUInt32LE(0x06054b50, 0);
  endOfCentralDirectory.writeUInt16LE(entries.length, 8);
  endOfCentralDirectory.writeUInt16LE(entries.length, 10);
  endOfCentralDirectory.writeUInt32LE(directory.length, 12);
  endOfCentralDirectory.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, endOfCentralDirectory]);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function makeDocxWithDocumentXml(documentXml: string): Buffer {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return buildZip([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rels },
    { name: "word/document.xml", data: documentXml },
  ]);
}

function makeDocx(paragraphs: string[]): Buffer {
  const body = paragraphs
    .map(
      (paragraph) =>
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(paragraph)}</w:t></w:r></w:p>`,
    )
    .join("");
  return makeDocxWithDocumentXml(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
}

function escapePdfText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildPdf(pageTexts: string[]): Buffer {
  const objects = new Map<number, string>();
  let nextId = 3;
  const pageIds: number[] = [];
  const pages: Array<{ pageId: number; contentId: number; text: string }> = [];
  for (const text of pageTexts) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    pages.push({ pageId, contentId, text });
  }
  const fontId = nextId++;
  objects.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objects.set(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageTexts.length} >>`,
  );
  for (const { pageId, contentId, text } of pages) {
    objects.set(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    const lines = text.split("\n");
    let stream = "BT\n/F1 12 Tf\n72 720 Td\n";
    lines.forEach((line, index) => {
      if (index > 0) {
        stream += "0 -14 Td\n";
      }
      stream += `(${escapePdfText(line)}) Tj\n`;
    });
    stream += "ET\n";
    objects.set(
      contentId,
      `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream`,
    );
  }
  objects.set(
    fontId,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  );

  const maxId = nextId - 1;
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id <= maxId; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, "latin1");
    pdf += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

function variedText(length: number): string {
  let seed = 0x12345678;
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let index = 0; index < length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    result += alphabet[seed % alphabet.length];
  }
  return result;
}

function patchCentralEntry(
  zip: Buffer,
  entryName: string,
  patch: { compressedSize?: number; uncompressedSize?: number },
): Buffer {
  const copy = Buffer.from(zip);
  let endOfCentralDirectory = -1;
  for (
    let offset = copy.length - 22;
    offset >= Math.max(0, copy.length - 22 - 0xffff);
    offset -= 1
  ) {
    if (
      copy.readUInt32LE(offset) === 0x06054b50 &&
      offset + 22 + copy.readUInt16LE(offset + 20) === copy.length
    ) {
      endOfCentralDirectory = offset;
      break;
    }
  }
  if (endOfCentralDirectory < 0) {
    throw new Error("EOCD not found");
  }
  const entryCount = copy.readUInt16LE(endOfCentralDirectory + 10);
  let position = copy.readUInt32LE(endOfCentralDirectory + 16);
  for (let index = 0; index < entryCount; index += 1) {
    const nameLength = copy.readUInt16LE(position + 28);
    const extraLength = copy.readUInt16LE(position + 30);
    const commentLength = copy.readUInt16LE(position + 32);
    const name = copy
      .subarray(position + 46, position + 46 + nameLength)
      .toString("utf8");
    if (name === entryName) {
      if (patch.compressedSize !== undefined) {
        copy.writeUInt32LE(patch.compressedSize, position + 20);
      }
      if (patch.uncompressedSize !== undefined) {
        copy.writeUInt32LE(patch.uncompressedSize, position + 24);
      }
      return copy;
    }
    position += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`entry not found: ${entryName}`);
}

async function expectImportError(
  input: Parameters<typeof importResumeFile>[0],
  code: string,
  status: number,
) {
  await expect(importResumeFile(input)).rejects.toMatchObject({
    code,
    status,
  });
}

describe("简历文件导入解析", () => {
  describe("detectMaterialImportFormat", () => {
    it("按字节识别 PDF 与 DOCX，普通 ZIP 和无关内容返回 null", () => {
      expect(detectMaterialImportFormat(buildPdf(["Hello"]))).toBe("pdf");
      expect(detectMaterialImportFormat(makeDocx(["Hello"]))).toBe("docx");
      expect(
        detectMaterialImportFormat(
          buildZip([{ name: "readme.txt", data: "plain zip" }]),
        ),
      ).toBeNull();
      expect(
        detectMaterialImportFormat(new TextEncoder().encode("not a resume")),
      ).toBeNull();
    });
  });

  it("PDF 导入成功：契约校验通过、默认标题、页数元数据、characterCount 等于 content 长度", async () => {
    const fileName = "我的简历.pdf";
    const result = await importResumeFile({
      fileName,
      bytes: buildPdf(["Hello Resume"]),
      format: "pdf",
    });
    const parsed = MaterialImportResponseSchema.parse(result);
    expect(parsed.material).toEqual({
      kind: "resume",
      title: "我的简历",
      content: "Hello Resume",
    });
    expect(parsed.meta).toEqual({
      format: "pdf",
      fileName,
      pageCount: 1,
      characterCount: parsed.material.content.length,
    });
  });

  it("DOCX 导入成功：中文可提取、pageCount 为 null、契约校验通过", async () => {
    const fileName = "我的简历.docx";
    const result = await importResumeFile({
      fileName,
      bytes: makeDocx(["Hello resume", "中文简历测试"]),
      format: "docx",
    });
    const parsed = MaterialImportResponseSchema.parse(result);
    expect(parsed.material.kind).toBe("resume");
    expect(parsed.material.title).toBe("我的简历");
    expect(parsed.material.content).toContain("Hello resume");
    expect(parsed.material.content).toContain("中文简历测试");
    expect(parsed.meta.format).toBe("docx");
    expect(parsed.meta.fileName).toBe(fileName);
    expect(parsed.meta.pageCount).toBeNull();
    expect(parsed.meta.characterCount).toBe(parsed.material.content.length);
  });

  it("PDF 达到 30 页仍可导入，第 31 页报 PDF_TOO_MANY_PAGES", async () => {
    const pageTexts = Array.from({ length: 30 }, (_, index) => `Page ${index + 1}`);
    const allowed = await importResumeFile({
      fileName: "30pages.pdf",
      bytes: buildPdf(pageTexts),
      format: "pdf",
    });
    expect(MaterialImportResponseSchema.parse(allowed).meta.pageCount).toBe(30);

    await expectImportError(
      {
        fileName: "31pages.pdf",
        bytes: buildPdf([...pageTexts, "Page 31"]),
        format: "pdf",
      },
      "MATERIAL_IMPORT_PDF_TOO_MANY_PAGES",
      422,
    );
  });

  it("PDF 0 页按 FILE_CORRUPTED 处理，而不是 TOO_MANY_PAGES", async () => {
    await expectImportError(
      { fileName: "zero.pdf", bytes: buildPdf([]), format: "pdf" },
      "MATERIAL_IMPORT_FILE_CORRUPTED",
      422,
    );
  });

  it("加密 PDF 报 PDF_ENCRYPTED", async () => {
    const bytes = new Uint8Array(Buffer.from(ENCRYPTED_PDF_BASE64, "base64"));
    expect(detectMaterialImportFormat(bytes)).toBe("pdf");
    await expectImportError(
      { fileName: "encrypted.pdf", bytes, format: "pdf" },
      "MATERIAL_IMPORT_PDF_ENCRYPTED",
      422,
    );
  });

  it("损坏的 PDF 报 FILE_CORRUPTED", async () => {
    await expectImportError(
      {
        fileName: "broken.pdf",
        bytes: new TextEncoder().encode("%PDF-1.4\nthis is not a real pdf"),
        format: "pdf",
      },
      "MATERIAL_IMPORT_FILE_CORRUPTED",
      422,
    );
  });

  it("扫描件/无文本 PDF 与空 DOCX 报 NO_TEXT_LAYER", async () => {
    await expectImportError(
      { fileName: "scan.pdf", bytes: buildPdf([""]), format: "pdf" },
      "MATERIAL_IMPORT_NO_TEXT_LAYER",
      422,
    );
    await expectImportError(
      { fileName: "empty.docx", bytes: makeDocx([]), format: "docx" },
      "MATERIAL_IMPORT_NO_TEXT_LAYER",
      422,
    );
  });

  it("DOCX 正文恰好 20000 字符可导入，超过 20000 报 CONTENT_TOO_LONG 且不静默截断", async () => {
    const allowed = await importResumeFile({
      fileName: "max.docx",
      bytes: makeDocx([variedText(20000)]),
      format: "docx",
    });
    expect(allowed.material.content.length).toBe(20000);
    expect(allowed.meta.characterCount).toBe(20000);

    await expectImportError(
      {
        fileName: "too-long.docx",
        bytes: makeDocx([variedText(20001)]),
        format: "docx",
      },
      "MATERIAL_IMPORT_CONTENT_TOO_LONG",
      422,
    );
  });

  it("长正文 PDF 报 CONTENT_TOO_LONG", async () => {
    const page = Array.from({ length: 20 }, () => "a".repeat(80)).join("\n");
    await expectImportError(
      {
        fileName: "long.pdf",
        bytes: buildPdf(Array.from({ length: 30 }, () => page)),
        format: "pdf",
      },
      "MATERIAL_IMPORT_CONTENT_TOO_LONG",
      422,
    );
  });

  it("格式与真实字节不一致、普通 ZIP 报 FORMAT_UNSUPPORTED（415）", async () => {
    await expectImportError(
      { fileName: "actually-docx.pdf", bytes: makeDocx(["Hello"]), format: "pdf" },
      "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
      415,
    );
    await expectImportError(
      { fileName: "actually-pdf.docx", bytes: buildPdf(["Hello"]), format: "docx" },
      "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
      415,
    );
    await expectImportError(
      {
        fileName: "plain.zip.docx",
        bytes: buildZip([{ name: "readme.txt", data: "hi" }]),
        format: "docx",
      },
      "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
      415,
    );
  });

  it("截断的 DOCX 容器：detect 返回 null，format=docx 导入报 415", async () => {
    const valid = makeDocx(["Hello"]);
    const truncated = valid.subarray(0, valid.length - 22);

    expect(detectMaterialImportFormat(truncated)).toBeNull();
    await expectImportError(
      { fileName: "truncated.docx", bytes: truncated, format: "docx" },
      "MATERIAL_IMPORT_FORMAT_UNSUPPORTED",
      415,
    );
  });

  it("DOCX 容器合法但正文 XML 损坏报 FILE_CORRUPTED", async () => {
    await expectImportError(
      {
        fileName: "broken.docx",
        bytes: makeDocxWithDocumentXml("<w:document><w:body>"),
        format: "docx",
      },
      "MATERIAL_IMPORT_FILE_CORRUPTED",
      422,
    );
  });

  it("ZIP 压缩比超过 100 报 RESOURCE_LIMIT_EXCEEDED", async () => {
    await expectImportError(
      {
        fileName: "ratio.docx",
        bytes: makeDocx(["a".repeat(50000)]),
        format: "docx",
      },
      "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
      422,
    );
  });

  it("ZIP 条目超过 256 报 RESOURCE_LIMIT_EXCEEDED", async () => {
    const extras = Array.from({ length: 256 }, (_, index) => ({
      name: `extra/${index}.txt`,
      data: "x",
    }));
    const bytes = buildZip([
      ...extras,
      {
        name: "word/document.xml",
        data: '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>',
      },
    ]);
    await expectImportError(
      { fileName: "many-entries.docx", bytes, format: "docx" },
      "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
      422,
    );
  });

  it("ZIP 声明展开总量超过 50 MB 报 RESOURCE_LIMIT_EXCEEDED", async () => {
    const bytes = patchCentralEntry(makeDocx(["Hello"]), "word/document.xml", {
      compressedSize: 1024 * 1024,
      uncompressedSize: 60 * 1024 * 1024,
    });
    await expectImportError(
      { fileName: "bomb.docx", bytes, format: "docx" },
      "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
      422,
    );
  });

  it("ZIP 条目的 compressedSize 为 0 报 RESOURCE_LIMIT_EXCEEDED", async () => {
    const bytes = patchCentralEntry(makeDocx(["Hello"]), "word/document.xml", {
      compressedSize: 0,
    });
    await expectImportError(
      { fileName: "zero-compressed.docx", bytes, format: "docx" },
      "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
      422,
    );
  });

  it("中央目录尺寸与实际解压结果不一致报 FILE_CORRUPTED", async () => {
    const bytes = patchCentralEntry(makeDocx(["Hello"]), "word/document.xml", {
      uncompressedSize: 5,
    });
    await expectImportError(
      { fileName: "forged.docx", bytes, format: "docx" },
      "MATERIAL_IMPORT_FILE_CORRUPTED",
      422,
    );
  });
});
