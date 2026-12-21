# Material import acceptance fixtures

Issue #33（简历 PDF/DOCX 导入）的 D 侧验收样例。所有内容均为虚构，不含真实个人信息。

## 文件

| 文件 | 预期 | 说明 |
| --- | --- | --- |
| `valid-mixed-1page.pdf` | 成功，PDF 1 页 | 中英混合文本 PDF |
| `valid-mixed-2pages.pdf` | 成功，PDF 2 页 | 中英混合文本 PDF |
| `valid-mixed.docx` | 成功，DOCX，`pageCount=null` | 中英混合文本 DOCX |
| `valid-mixed-short.docx` | 成功，DOCX | 短文本中英混合 DOCX |
| `corrupted-truncated.pdf` | 解析失败 `MATERIAL_IMPORT_FILE_CORRUPTED` | 保留 PDF 头但文件截断 |
| `encrypted.pdf` | 解析失败 `MATERIAL_IMPORT_PDF_ENCRYPTED` | 无密码无法打开的加密 PDF |
| `scanned-no-text.pdf` | 解析失败 `MATERIAL_IMPORT_NO_TEXT_LAYER` | 图片型 PDF，无文本层 |
| `too-many-pages-31.pdf` | 解析失败 `MATERIAL_IMPORT_PDF_TOO_MANY_PAGES` | 31 页，超过 30 页上限 |
| `too-long-20050.docx` | 解析失败 `MATERIAL_IMPORT_CONTENT_TOO_LONG` | 规范化后 20,050 字符，禁止静默截断 |
| `corrupted-document-xml.docx` | 解析失败 `MATERIAL_IMPORT_FILE_CORRUPTED` | ZIP 合法且含 `word/document.xml`，但 XML 损坏 |
| `truncated.docx` | 路由层 415 `MATERIAL_IMPORT_FORMAT_UNSUPPORTED` | 不是合法 ZIP，格式探测返回 null |
| `ordinary.zip` | 路由层 415 `MATERIAL_IMPORT_FORMAT_UNSUPPORTED` | 普通 ZIP，缺 `word/document.xml` |
| `plain.txt` | 路由层 415 `MATERIAL_IMPORT_FORMAT_UNSUPPORTED` | 非 PDF/DOCX |

精确预期见 [`manifest.json`](./manifest.json)。

## 使用口径

- 这些文件是测试夹具，不是应用数据；不要写入数据库或长期文件存储。
- 合法 PDF 的页数必须使用真实 PDF 页数；DOCX 的 `pageCount` 固定为 `null`。
- `characterCount` 必须等于最终 `material.content.length`；成功样例的字符数已经按当前 `normalizeMaterialText` 口径写入 manifest，若解析提取实现变化需同步更新。
- 截断 DOCX 当前按 B/C 已约定的探测规则返回 415；如果后续决定改为 422，需要同时更新 PR 说明和本 manifest。
- 加密 DOCX 未包含在此目录：契约没有独立错误码，C 的测试已注明按 `MATERIAL_IMPORT_FILE_CORRUPTED` 处理。
- 路由层参数/大小/超时由上传路由负责；本目录的 `truncated.docx`、`ordinary.zip`、`plain.txt` 用于验证 415 探测，不用于验证 422 parser 错误。
- `valid-mixed-2pages.pdf` 的文本提取会看到 PDF.js 对两个页面内容的连接文本；`characterCount` 以解析器实际返回的 `material.content.length` 为准，manifest 的值是当前 D 环境复核值。
- 文件总大小约 421 KB，未引入大二进制；不放入图片源文件，只保留生成后的 PDF/文档夹具。
