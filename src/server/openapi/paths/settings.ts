import { errorResponse } from "../helpers";

export const settingsPaths = {
  "/api/settings": {
    get: {
      summary: "读取脱敏后的模型设置",
      responses: {
        "200": {
          description: "当前模型设置",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProviderSettings" },
            },
          },
        },
        "403": errorResponse("仅允许本机访问"),
      },
    },
    put: {
      summary: "保存模型设置到本机 .env.local",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/UpdateProviderSettings",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "设置已保存，需要重启服务",
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/SaveProviderSettingsResponse",
              },
            },
          },
        },
        "403": errorResponse("仅允许本机访问"),
        "422": errorResponse("设置参数错误"),
      },
    },
  },
  "/api/settings/test": {
    post: {
      summary: "使用当前表单临时测试模型连接，不保存密钥",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/UpdateProviderSettings",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "连接测试结果",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProviderTestResult" },
            },
          },
        },
        "403": errorResponse("仅允许本机访问"),
        "422": errorResponse("设置参数错误"),
      },
    },
  },
};
