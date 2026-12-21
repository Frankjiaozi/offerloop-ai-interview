import { inflateRawSync } from "node:zlib";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import {
  MATERIAL_IMPORT_LIMITS,
  defaultMaterialImportTitle,
  type MaterialImportFormat,
  type MaterialImportResponse,
} from "@/contracts/materials";
import {
  AppError,
  createMaterialImportError,
} from "@/server/errors";
import { normalizeMaterialText } from "@/server/rag/materials";

const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const PDF_HEADER_SCAN_BYTES = 1024;

const ZIP_LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const ZIP_CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06064b50;
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EXTRA_FIELD_ID = 0x0001;
const ZIP_FLAG_ENCRYPTED = 0x0001;
const ZIP_METHOD_STORED = 0;
const ZIP_METHOD_DEFLATED = 8;
const ZIP64_MARKER_16 = 0xffff;
const ZIP64_MARKER_32 = 0xffffffff;
const ZIP_MAX_COMMENT_BYTES = 0xffff;
const ZIP_END_OF_CENTRAL_DIRECTORY_MIN_BYTES = 22;
const ZIP_CENTRAL_DIRECTORY_MIN_BYTES = 46;
const ZIP_LOCAL_FILE_HEADER_MIN_BYTES = 30;

export interface ResumeFileImportInput {
  /** 路由已校验并 trim 的文件名（1~255 字符）。 */
  fileName: string;
  /** 文件真实字节，Buffer 可直接传入。 */
  bytes: Uint8Array;
  /** 路由按文件字节判定的格式；解析器会再次复核。 */
  format: MaterialImportFormat;
}

interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

interface Zip64Requirements {
  uncompressedSize: boolean;
  compressedSize: boolean;
  localHeaderOffset: boolean;
}

interface Zip64Values {
  uncompressedSize: number;
  compressedSize: number;
  localHeaderOffset: number;
}

class ZipFormatError extends Error {
  constructor(message = "Invalid ZIP archive") {
    super(message);
    this.name = "ZipFormatError";
  }
}

function toDataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  const scanLimit =
    Math.min(bytes.length, PDF_HEADER_SCAN_BYTES) - PDF_HEADER.length;
  for (let offset = 0; offset <= scanLimit; offset += 1) {
    let matched = true;
    for (let index = 0; index < PDF_HEADER.length; index += 1) {
      if (bytes[offset + index] !== PDF_HEADER[index]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
}

function hasZipLocalHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function readZip64Uint(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ZipFormatError("ZIP64 value is too large");
  }
  return Number(value);
}

function findEndOfCentralDirectory(view: DataView): number {
  if (view.byteLength < ZIP_END_OF_CENTRAL_DIRECTORY_MIN_BYTES) {
    return -1;
  }
  const lowestOffset = Math.max(
    0,
    view.byteLength -
      ZIP_END_OF_CENTRAL_DIRECTORY_MIN_BYTES -
      ZIP_MAX_COMMENT_BYTES,
  );
  for (
    let offset = view.byteLength - ZIP_END_OF_CENTRAL_DIRECTORY_MIN_BYTES;
    offset >= lowestOffset;
    offset -= 1
  ) {
    if (
      view.getUint32(offset, true) ===
      ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      const commentLength = view.getUint16(offset + 20, true);
      if (offset + ZIP_END_OF_CENTRAL_DIRECTORY_MIN_BYTES + commentLength === view.byteLength) {
        return offset;
      }
    }
  }
  return -1;
}

function readZip64Extra(
  view: DataView,
  extraStart: number,
  extraLength: number,
  requirements: Zip64Requirements,
): Zip64Values {
  const end = extraStart + extraLength;
  let position = extraStart;
  while (position + 4 <= end) {
    const headerId = view.getUint16(position, true);
    const dataSize = view.getUint16(position + 2, true);
    const dataStart = position + 4;
    const dataEnd = dataStart + dataSize;
    if (dataEnd > end) {
      throw new ZipFormatError("ZIP extra field out of bounds");
    }
    if (headerId === ZIP64_EXTRA_FIELD_ID) {
      let cursor = dataStart;
      const values: Zip64Values = {
        uncompressedSize: 0,
        compressedSize: 0,
        localHeaderOffset: 0,
      };
      if (requirements.uncompressedSize) {
        if (cursor + 8 > dataEnd) {
          throw new ZipFormatError("ZIP64 uncompressed size missing");
        }
        values.uncompressedSize = readZip64Uint(view, cursor);
        cursor += 8;
      }
      if (requirements.compressedSize) {
        if (cursor + 8 > dataEnd) {
          throw new ZipFormatError("ZIP64 compressed size missing");
        }
        values.compressedSize = readZip64Uint(view, cursor);
        cursor += 8;
      }
      if (requirements.localHeaderOffset) {
        if (cursor + 8 > dataEnd) {
          throw new ZipFormatError("ZIP64 local header offset missing");
        }
        values.localHeaderOffset = readZip64Uint(view, cursor);
      }
      return values;
    }
    position = dataEnd;
  }
  throw new ZipFormatError("ZIP64 extra field missing");
}

function readCentralDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = toDataView(bytes);
  const endOfCentralDirectoryOffset = findEndOfCentralDirectory(view);
  if (endOfCentralDirectoryOffset < 0) {
    throw new ZipFormatError("ZIP end of central directory not found");
  }

  let entryCount = view.getUint16(endOfCentralDirectoryOffset + 10, true);
  let directorySize = view.getUint32(endOfCentralDirectoryOffset + 12, true);
  let directoryOffset = view.getUint32(endOfCentralDirectoryOffset + 16, true);

  if (
    entryCount === ZIP64_MARKER_16 ||
    directorySize === ZIP64_MARKER_32 ||
    directoryOffset === ZIP64_MARKER_32
  ) {
    if (
      endOfCentralDirectoryOffset < 20 ||
      view.getUint32(endOfCentralDirectoryOffset - 20, true) !==
        ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE
    ) {
      throw new ZipFormatError("ZIP64 locator missing");
    }
    const zip64EndOffset = readZip64Uint(
      view,
      endOfCentralDirectoryOffset - 12,
    );
    if (
      zip64EndOffset + 56 > view.byteLength ||
      view.getUint32(zip64EndOffset, true) !==
        ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      throw new ZipFormatError("ZIP64 end of central directory missing");
    }
    if (entryCount === ZIP64_MARKER_16) {
      entryCount = readZip64Uint(view, zip64EndOffset + 32);
    }
    if (directorySize === ZIP64_MARKER_32) {
      directorySize = readZip64Uint(view, zip64EndOffset + 40);
    }
    if (directoryOffset === ZIP64_MARKER_32) {
      directoryOffset = readZip64Uint(view, zip64EndOffset + 48);
    }
  }

  if (directoryOffset + directorySize > view.byteLength) {
    throw new ZipFormatError("ZIP central directory out of bounds");
  }

  const entries: ZipEntry[] = [];
  let position = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (
      position + ZIP_CENTRAL_DIRECTORY_MIN_BYTES > view.byteLength ||
      view.getUint32(position, true) !== ZIP_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      throw new ZipFormatError("ZIP central directory entry missing");
    }
    const flags = view.getUint16(position + 8, true);
    const method = view.getUint16(position + 10, true);
    let compressedSize = view.getUint32(position + 20, true);
    let uncompressedSize = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true);
    const commentLength = view.getUint16(position + 32, true);
    let localHeaderOffset = view.getUint32(position + 42, true);

    const nameStart = position + ZIP_CENTRAL_DIRECTORY_MIN_BYTES;
    const extraStart = nameStart + nameLength;
    const nextPosition = extraStart + extraLength + commentLength;
    if (nextPosition > view.byteLength) {
      throw new ZipFormatError("ZIP central directory entry out of bounds");
    }

    const requirements: Zip64Requirements = {
      uncompressedSize: uncompressedSize === ZIP64_MARKER_32,
      compressedSize: compressedSize === ZIP64_MARKER_32,
      localHeaderOffset: localHeaderOffset === ZIP64_MARKER_32,
    };
    if (
      requirements.uncompressedSize ||
      requirements.compressedSize ||
      requirements.localHeaderOffset
    ) {
      const zip64 = readZip64Extra(
        view,
        extraStart,
        extraLength,
        requirements,
      );
      if (requirements.uncompressedSize) {
        uncompressedSize = zip64.uncompressedSize;
      }
      if (requirements.compressedSize) {
        compressedSize = zip64.compressedSize;
      }
      if (requirements.localHeaderOffset) {
        localHeaderOffset = zip64.localHeaderOffset;
      }
    }

    const name = new TextDecoder().decode(
      new Uint8Array(
        view.buffer,
        view.byteOffset + nameStart,
        nameLength,
      ),
    );
    entries.push({
      name,
      method,
      flags,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    position = nextPosition;
  }
  return entries;
}

function createResourceLimitError() {
  return createMaterialImportError(
    "MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
  );
}

function assertZipArchiveLimits(entries: ZipEntry[]): void {
  if (entries.length > MATERIAL_IMPORT_LIMITS.maxArchiveEntries) {
    throw createResourceLimitError();
  }
  let totalUncompressed = 0;
  for (const entry of entries) {
    // 目录条目的尺寸为 0，不参与压缩比计算。
    if (entry.name.endsWith("/")) {
      continue;
    }
    // 空 entry 同样不能压缩出 0 字节，视为异常构造。
    if (entry.compressedSize === 0) {
      throw createResourceLimitError();
    }
    if (
      entry.uncompressedSize >
      entry.compressedSize * MATERIAL_IMPORT_LIMITS.maxCompressionRatio
    ) {
      throw createResourceLimitError();
    }
    totalUncompressed += entry.uncompressedSize;
    if (totalUncompressed > MATERIAL_IMPORT_LIMITS.maxDecompressedBytes) {
      throw createResourceLimitError();
    }
  }
}

function isBufferTooLargeError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE"
  );
}

function verifyZipArchiveContents(bytes: Uint8Array, entries: ZipEntry[]): void {
  // 中央目录里的尺寸可以伪造，真正解压一次确认展开大小与声明一致。
  const view = toDataView(bytes);
  let totalDecompressed = 0;
  for (const entry of entries) {
    if (entry.name.endsWith("/")) {
      continue;
    }
    const localOffset = entry.localHeaderOffset;
    if (
      localOffset + ZIP_LOCAL_FILE_HEADER_MIN_BYTES > view.byteLength ||
      view.getUint32(localOffset, true) !== ZIP_LOCAL_FILE_HEADER_SIGNATURE
    ) {
      throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
    }
    const flags = view.getUint16(localOffset + 6, true);
    const localMethod = view.getUint16(localOffset + 8, true);
    const nameLength = view.getUint16(localOffset + 26, true);
    const extraLength = view.getUint16(localOffset + 28, true);
    const dataStart =
      localOffset +
      ZIP_LOCAL_FILE_HEADER_MIN_BYTES +
      nameLength +
      extraLength;
    const dataEnd = dataStart + entry.compressedSize;
    if (
      dataEnd > view.byteLength ||
      localMethod !== entry.method ||
      (flags & ZIP_FLAG_ENCRYPTED) !== 0
    ) {
      throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
    }

    let actualSize: number;
    if (entry.method === ZIP_METHOD_STORED) {
      if (entry.compressedSize !== entry.uncompressedSize) {
        throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
      }
      actualSize = entry.compressedSize;
    } else if (entry.method === ZIP_METHOD_DEFLATED) {
      const remainingBudget =
        MATERIAL_IMPORT_LIMITS.maxDecompressedBytes - totalDecompressed;
      if (remainingBudget <= 0) {
        throw createResourceLimitError();
      }
      let inflated: Buffer;
      try {
        inflated = inflateRawSync(bytes.subarray(dataStart, dataEnd), {
          maxOutputLength: remainingBudget,
        });
      } catch (error) {
        if (isBufferTooLargeError(error)) {
          throw createResourceLimitError();
        }
        throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
      }
      actualSize = inflated.length;
      if (actualSize !== entry.uncompressedSize) {
        throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
      }
      if (
        actualSize >
        entry.compressedSize * MATERIAL_IMPORT_LIMITS.maxCompressionRatio
      ) {
        throw createResourceLimitError();
      }
    } else {
      throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
    }

    totalDecompressed += actualSize;
    if (totalDecompressed > MATERIAL_IMPORT_LIMITS.maxDecompressedBytes) {
      throw createResourceLimitError();
    }
  }
}

/**
 * 只看文件字节判断格式，不信任扩展名或 MIME。
 * PDF 判断文件头；DOCX 必须是包含 word/document.xml 的 ZIP。
 */
export function detectMaterialImportFormat(
  bytes: Uint8Array,
): MaterialImportFormat | null {
  if (hasPdfHeader(bytes)) {
    return "pdf";
  }
  if (!hasZipLocalHeader(bytes)) {
    return null;
  }
  try {
    const entries = readCentralDirectory(bytes);
    return entries.some((entry) => entry.name === "word/document.xml")
      ? "docx"
      : null;
  } catch {
    return null;
  }
}

function mapPdfError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const name =
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    typeof (error as { name?: unknown }).name === "string"
      ? (error as { name: string }).name
      : "";
  if (name === "PasswordException") {
    return createMaterialImportError("MATERIAL_IMPORT_PDF_ENCRYPTED");
  }
  return createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
}

function buildImportResponse(
  format: MaterialImportFormat,
  fileName: string,
  rawText: string,
  pageCount: number | null,
): MaterialImportResponse {
  const content = normalizeMaterialText(rawText);
  if (!content) {
    throw createMaterialImportError("MATERIAL_IMPORT_NO_TEXT_LAYER");
  }
  if (content.length > MATERIAL_IMPORT_LIMITS.maxContentChars) {
    throw createMaterialImportError("MATERIAL_IMPORT_CONTENT_TOO_LONG");
  }
  return {
    material: {
      kind: "resume",
      title: defaultMaterialImportTitle(fileName),
      content,
    },
    meta: {
      format,
      fileName,
      pageCount,
      characterCount: content.length,
    },
  };
}

async function importPdf(
  fileName: string,
  bytes: Uint8Array,
): Promise<MaterialImportResponse> {
  let pdf;
  try {
    pdf = await getDocumentProxy({ data: bytes });
  } catch (error) {
    throw mapPdfError(error);
  }

  try {
    const pageCount = pdf.numPages;
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
    }
    if (pageCount > MATERIAL_IMPORT_LIMITS.maxPdfPages) {
      throw createMaterialImportError("MATERIAL_IMPORT_PDF_TOO_MANY_PAGES");
    }
    const result = await extractText(pdf, { mergePages: true });
    return buildImportResponse("pdf", fileName, result.text, pageCount);
  } catch (error) {
    throw mapPdfError(error);
  }
}

function inspectDocxArchive(bytes: Uint8Array): void {
  let entries: ZipEntry[];
  try {
    entries = readCentralDirectory(bytes);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
  }
  if (!entries.some((entry) => entry.name === "word/document.xml")) {
    throw createMaterialImportError("MATERIAL_IMPORT_FORMAT_UNSUPPORTED");
  }
  assertZipArchiveLimits(entries);
  verifyZipArchiveContents(bytes, entries);
}

async function importDocx(
  fileName: string,
  bytes: Uint8Array,
): Promise<MaterialImportResponse> {
  inspectDocxArchive(bytes);
  let rawText: string;
  try {
    const result = await mammoth.extractRawText({
      buffer: Buffer.from(bytes),
    });
    rawText = result.value;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw createMaterialImportError("MATERIAL_IMPORT_FILE_CORRUPTED");
  }
  return buildImportResponse("docx", fileName, rawText, null);
}

/**
 * 解析简历文件为可回填的材料草稿，不保存原始文件、不写数据库、
 * 不打印正文。超长正文报错，绝不静默截断。
 */
export async function importResumeFile(
  input: ResumeFileImportInput,
): Promise<MaterialImportResponse> {
  const actualFormat = detectMaterialImportFormat(input.bytes);
  if (actualFormat === null || actualFormat !== input.format) {
    throw createMaterialImportError("MATERIAL_IMPORT_FORMAT_UNSUPPORTED");
  }
  if (input.format === "pdf") {
    return importPdf(input.fileName, input.bytes);
  }
  return importDocx(input.fileName, input.bytes);
}
