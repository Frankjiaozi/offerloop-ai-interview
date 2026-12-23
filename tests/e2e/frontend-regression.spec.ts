import { expect, test, type APIRequestContext } from "@playwright/test";

async function createInterview(request: APIRequestContext) {
  const response = await request.post("/api/interviews", {
    data: {
      roleSlug: "java-backend",
      difficulty: "mid",
      mode: "practice",
      questionCount: 5,
      durationMinutes: 30,
      focusAreas: [],
      materials: [],
    },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()) as { id: string };
}

test("首页只有一个主地标，模式入口在配置页带入真实准备参数", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("main")).toHaveCount(1);
  // 首页不再放模式入口，入口都在配置页
  await expect(page.getByRole("link", { name: /压力面试/ })).toHaveCount(0);

  await page.goto("/interview/new?mode=stress");
  await expect(
    page.getByRole("button", { name: /压力面试/ }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.goto("/interview/new?focus=materials");
  await expect(page.locator("#materials-heading")).toBeInViewport();
});

test("从开始面试返回训练总览时播放页面进入过渡", async ({ page }) => {
  await page.goto("/interview/new");
  await expect(
    page.getByRole("heading", { name: "配置这次练习" }),
  ).toBeVisible();

  await page.evaluate(() => {
    const trackedWindow = window as Window & {
      __riseAnimationStarts?: number;
    };
    trackedWindow.__riseAnimationStarts = 0;
    document.addEventListener(
      "animationstart",
      (event) => {
        if ((event as AnimationEvent).animationName === "rise-in") {
          trackedWindow.__riseAnimationStarts =
            (trackedWindow.__riseAnimationStarts ?? 0) + 1;
        }
      },
      true,
    );
  });

  await page.getByRole("link", { name: "训练总览" }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: /下一场面试了吗/ }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __riseAnimationStarts?: number;
            }
          ).__riseAnimationStarts ?? 0,
      ),
    )
    .toBeGreaterThan(0);

  const animationName = await page
    .locator("main .rise-in")
    .evaluate((node) => getComputedStyle(node).animationName);
  expect(animationName).toContain("rise-in");
});

test("320px 设置页不横向溢出且移动端只保留一套模型操作", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "模型设置" }),
  ).toBeVisible();

  const layout = await page.evaluate(() => ({
    viewport: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport);
  await expect(page.getByRole("button", { name: "保存设置" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "测试连接" })).toHaveCount(1);
});

test("右侧转录采用左右聊天气泡并展示发送动画", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  let voiceSessionRequest: unknown = null;
  await page.route("**/api/speech/realtime/sessions", async (route) => {
    voiceSessionRequest = route.request().postDataJSON();
    await route.abort();
  });
  await page.route(/\/api\/interviews\/[^/]+\/answers$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue();
  });

  const session = await createInterview(request);
  await page.goto(`/interview/${session.id}`);
  await expect.poll(() => voiceSessionRequest).toEqual({
    interviewId: session.id,
    inputMode: "manual",
  });
  const answerText = "我负责订单幂等链路，使用唯一键和补偿任务保证最终一致。";
  await page.getByRole("textbox", { name: "面试回答" }).fill(answerText);
  await page.getByRole("button", { name: "发送回答" }).click();

  const pending = page.locator(
    ".transcript-message-stream .message-row.pending",
  );
  await expect(pending).toBeVisible();
  await expect(pending).toContainText(answerText);
  await expect(pending).toContainText("正在发送");
  const sendingAnimation = await pending
    .locator(".message-bubble")
    .evaluate((node) => getComputedStyle(node).animationName);
  expect(sendingAnimation).toContain("transcript-outgoing-bubble-in");

  const candidate = page
    .locator(".transcript-message-stream .message-row.candidate")
    .last();
  await expect(candidate).toContainText(answerText);
  await expect(candidate).toContainText("已发送");
  await expect(candidate).toHaveClass(/is-entering/);

  const layout = await page.evaluate(() => {
    const rows = document.querySelectorAll<HTMLElement>(
      ".transcript-message-stream .message-row.plain",
    );
    const interviewer = rows[0];
    const latestCandidate = rows[rows.length - 2];
    const metrics = (row: HTMLElement) => {
      const bubble = row.querySelector<HTMLElement>(".message-bubble")!;
      const avatar = row.querySelector<HTMLElement>(".message-avatar")!;
      const rowBox = row.getBoundingClientRect();
      const bubbleBox = bubble.getBoundingClientRect();
      const avatarBox = avatar.getBoundingClientRect();
      return {
        avatarLeftGap: avatarBox.left - rowBox.left,
        avatarRightGap: rowBox.right - avatarBox.right,
        bubbleLeft: bubbleBox.left,
        bubbleRight: bubbleBox.right,
        avatarRight: avatarBox.right,
        avatarLeft: avatarBox.left,
        background: getComputedStyle(bubble).backgroundColor,
        animation: getComputedStyle(bubble).animationName,
      };
    };
    return {
      interviewer: metrics(interviewer),
      candidate: metrics(latestCandidate),
    };
  });

  expect(layout.interviewer.avatarLeftGap).toBeLessThan(2);
  expect(layout.candidate.avatarRightGap).toBeLessThan(2);
  expect(layout.interviewer.bubbleLeft).toBeGreaterThanOrEqual(
    layout.interviewer.avatarRight,
  );
  expect(layout.candidate.bubbleRight).toBeLessThanOrEqual(
    layout.candidate.avatarLeft,
  );
  expect(layout.candidate.background).toBe("rgb(255, 243, 191)");
  expect(layout.candidate.animation).toContain(
    "transcript-outgoing-bubble-in",
  );
});

test("768px 面试间顶栏不裁切，暂停后可以恢复", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.route("**/api/speech/realtime/sessions", (route) =>
    route.abort(),
  );
  const session = await createInterview(request);
  await page.goto(`/interview/${session.id}`);

  const exitButton = page.getByRole("button", { name: "退出面试间" });
  await expect(exitButton).toBeVisible();
  const box = await exitButton.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(768);

  const answer = page.getByRole("textbox", { name: "面试回答" });
  await expect(answer).toBeVisible();
  const initialAnswerBox = await answer.boundingBox();
  expect(initialAnswerBox!.height).toBeGreaterThanOrEqual(104);

  await expect(page.locator("#room-voice-waveform")).toHaveCount(0);
  const waveformToggle = page.getByRole("button", {
    name: "显示麦克风声波",
  });
  await expect(waveformToggle).toBeVisible();
  await waveformToggle.click();
  await expect(page.locator("#room-voice-waveform")).toBeVisible();
  await page.getByRole("button", { name: "隐藏麦克风声波" }).click();
  await expect(page.locator("#room-voice-waveform")).toHaveCount(0);

  await answer.fill(
    Array.from(
      { length: 8 },
      (_, index) => `第 ${index + 1} 行：保留前面已经录入的回答内容。`,
    ).join("\n"),
  );
  await expect
    .poll(async () => Math.round((await answer.boundingBox())!.height))
    .toBeGreaterThan(initialAnswerBox!.height + 30);
  const expandedAnswerBox = await answer.boundingBox();
  for (const name of ["开始回答", "结束并生成报告"]) {
    const button = await page
      .getByRole("button", { name })
      .boundingBox();
    expect(button!.y).toBeGreaterThanOrEqual(
      expandedAnswerBox!.y + expandedAnswerBox!.height + 16,
    );
  }

  await page.getByRole("button", { name: "暂停面试" }).click();
  const pausedDialog = page.getByRole("dialog", { name: "面试已暂停" });
  await expect(pausedDialog).toBeVisible();
  await pausedDialog.getByRole("button", { name: "继续面试" }).click();
  await expect(pausedDialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "暂停面试" }),
  ).toBeVisible();
});
