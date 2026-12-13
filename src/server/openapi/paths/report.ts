import { errorResponse, idParameter } from "../helpers";

export const reportPaths = {
  "/api/interviews/{id}/report": {
    get: {
      summary: "读取已经生成的能力报告",
      parameters: [idParameter],
      responses: {
        "200": {
          description: "能力报告",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InterviewReport" },
            },
          },
        },
        "404": errorResponse("报告尚未生成"),
      },
    },
  },
};
