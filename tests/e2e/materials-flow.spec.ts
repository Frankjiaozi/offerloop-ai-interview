import path from "node:path";
import { expect, test } from "@playwright/test";

test("带简历和 JD 材料完成面试并在报告中看到材料来源", async ({ page }) => {
  await page.route("**/api/speech/realtime/sessions", (route) =>
    route.abort(),
  );
  await page.goto("/interview/new");
  await expect(
    page.getByRole("heading", { name: "配置这次练习" }),
  ).toBeVisible();

  const startButton = page.getByRole("button", { name: "进入面试间" });
  await expect(startButton).toBeEnabled();

  await page.getByLabel("选择简历文件").setInputFiles(
    path.resolve(
      process.cwd(),
      "tests/fixtures/material-import/valid-mixed-1page.pdf",
    ),
  );
  await expect(page.locator("#material-resume-title")).toHaveValue(
    "valid-mixed-1page",
  );
  await expect(page.locator("#material-resume-content")).toContainText("林晓");
  await expect(
    page.getByText(/已从 valid-mixed-1page\.pdf 导入 · PDF · 1 页/),
  ).toBeVisible();
  await page.locator("#material-resume-title").fill("E2E 简历");
  await page.locator("#material-jd-title").fill("E2E Java 后端 JD");
  await page
    .locator("#material-jd-content")
    .fill(
      "目标岗位要求熟悉 Java、Spring Boot、MySQL、Redis，有消息队列和幂等设计经验。",
    );
  await expect(page.getByText("2/3 已填写")).toBeVisible();

  await startButton.click();
  await expect(page).toHaveURL(/\/interview\/[^/]+$/);

  const answer = page.getByRole("textbox", { name: "面试回答" });
  await expect(answer).toBeVisible();
  await expect(answer).toBeEnabled();
  await answer.fill(
    "我会用业务唯一键和数据库唯一索引保证幂等，同时结合消息确认和重试策略处理重复消费。排查时用消息 ID、业务 ID 和链路日志定位重复来源，并通过补偿任务核对最终状态。",
  );
  await page.getByRole("button", { name: "发送回答" }).click();
  await expect(
    page.locator(".transcript-message-stream .message-row.candidate").last(),
  ).toContainText("已发送");

  await page.getByRole("button", { name: "结束并生成报告" }).click();
  const dialog = page.getByRole("dialog", { name: "结束这次面试？" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "确认生成报告" }).click();

  await expect(page).toHaveURL(/\/report\/[^/]+$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "逐题复盘" })).toBeVisible();
  await expect(
    page.getByText("简历：E2E 简历", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("目标岗位 JD：E2E Java 后端 JD", { exact: true }).first(),
  ).toBeVisible();
});
