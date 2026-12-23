import { expect, test } from "@playwright/test";

test("完成一场模拟面试并打开五维报告", async ({ page }) => {
  await page.route("**/api/speech/realtime/sessions", (route) =>
    route.abort(),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /下一场面试了吗/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "立即开始" }).click();
  await expect(page.getByRole("heading", { name: "配置这次练习" })).toBeVisible();

  const startButton = page.getByRole("button", { name: "进入面试间" });
  await expect(startButton).toBeEnabled();
  await startButton.click();
  await expect(page).toHaveURL(/\/interview\/[^/]+$/);

  const answer = page.getByRole("textbox", { name: "面试回答" });
  await expect(answer).toBeVisible();
  await expect(answer).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "开始回答" }),
  ).toBeVisible();
  await answer.fill(
    "首先我会基于业务唯一键实现幂等，例如建立去重表或唯一索引；然后检查消息确认时机和重试策略。排查时结合消息 ID、业务 ID 和链路日志定位重复来源，并用补偿任务核对最终状态。",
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
  await expect(page.getByText("本次评分参考的岗位知识")).toBeVisible();
});

test("模型设置页可以检查离线提供方", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "模型设置" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "阿里云语音识别" }),
  ).toBeVisible();
  await expect(page.getByText("项目 AppKey")).toBeVisible();
  await page.getByRole("button", { name: "DeepSeek 官方" }).click();
  await expect(
    page.locator('input[value="https://api.deepseek.com"]'),
  ).toBeVisible();
  await expect(
    page.locator('input[value="deepseek-flash"]'),
  ).toBeVisible();
  await expect(page.getByText(/官方默认使用 Responses API/)).toBeVisible();
  const maxTokens = page.locator('input[type="number"][max="384000"]');
  await maxTokens.fill("100000");
  await expect(maxTokens).toHaveValue("100000");
  await page.getByRole("button", { name: "离线规则引擎" }).click();
  await page.getByRole("button", { name: "测试连接" }).click();
  await expect(page.getByText("离线规则提供方可用")).toBeVisible();
  await expect(page.getByText("密钥不会返回到浏览器")).toBeVisible();
});
