import { MATERIAL_IMPORT_VALIDATION_ERROR } from "@/contracts/materials";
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
        "413": errorResponse(
          "MATERIAL_IMPORT_FILE_TOO_LARGE：简历文件大小不能超过 10 MB",
        ),
        "415": errorResponse(
          "MATERIAL_IMPORT_FORMAT_UNSUPPORTED：仅支持 PDF（.pdf）或 DOCX（.docx）格式的简历文件",
        ),
        "422": errorResponse(
          `${MATERIAL_IMPORT_VALIDATION_ERROR.code}：参数校验失败（kind 缺失或非 resume、file 缺失、multipart 字段名或结构错误、fileName 不合法），不占用 MATERIAL_IMPORT_* 错误码；MATERIAL_IMPORT_PDF_TOO_MANY_PAGES / MATERIAL_IMPORT_FILE_CORRUPTED / MATERIAL_IMPORT_PDF_ENCRYPTED / MATERIAL_IMPORT_NO_TEXT_LAYER / MATERIAL_IMPORT_CONTENT_TOO_LONG / MATERIAL_IMPORT_RESOURCE_LIMIT_EXCEEDED：参数校验通过后的文件解析失败`,
        ),
        "500": errorResponse("服务端错误"),
        "504": errorResponse(
          "MATERIAL_IMPORT_TIMEOUT：文件解析超时，请稍后重试",
        ),
      },
    },
  },
};
