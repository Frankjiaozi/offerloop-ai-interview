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
};
