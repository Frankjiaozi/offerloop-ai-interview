import { errorResponse } from "../helpers";

export const platformPaths = {
  "/api/health": {
    get: {
      summary: "健康检查、种子数据状态与模型提供方",
      responses: { "200": { description: "服务可用" } },
    },
  },
  "/api/roles": {
    get: {
      summary: "岗位列表",
      responses: {
        "200": {
          description: "岗位列表",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: { $ref: "#/components/schemas/Role" },
              },
            },
          },
        },
      },
    },
  },
  "/api/dashboard": {
    get: {
      summary: "成长面板聚合数据",
      responses: {
        "200": {
          description: "成长面板",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Dashboard" },
            },
          },
        },
        "500": errorResponse("服务端错误"),
      },
    },
  },
  "/api/materials/import": {
    post: {
      summary: "从 PDF/DOCX 文件提取简历正文并生成可修改草稿",
      description:
        "当前仅支持简历（kind=resume）。服务端不信任扩展名或 MIME，按文件真实内容校验格式；原始文件不持久化，解析完成后仅返回可回填草稿的标题与正文，整体材料仍受创建面试时最多 3 条限制。",
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              $ref: "#/components/schemas/MaterialImportRequest",
            },
          },
        },
      },
      responses: {
        "200": {
          description:
            "解析成功，返回可回填到简历草稿的材料与解析元数据；不返回原始文件内容",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/MaterialImportResponse",
              },
            },
          },
        },
        "413": errorResponse("MATERIAL_IMPORT_FILE_TOO_LARGE：文件超过 10 MB"),
        "415": errorResponse(
          "MATERIAL_IMPORT_FORMAT_UNSUPPORTED：仅支持 .pdf 或 .docx 文件",
        ),
        "422": errorResponse(
          "VALIDATION_ERROR：kind 缺失或非法、file 缺失；MATERIAL_IMPORT_PDF_TOO_MANY_PAGES / MATERIAL_IMPORT_FILE_CORRUPTED / MATERIAL_IMPORT_PDF_ENCRYPTED / MATERIAL_IMPORT_NO_TEXT_LAYER / MATERIAL_IMPORT_CONTENT_TOO_LONG / MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED",
        ),
        "500": errorResponse("服务端错误"),
        "504": errorResponse(
          "MATERIAL_IMPORT_TIMEOUT：文件解析超过 10 秒",
        ),
      },
    },
  },
};
