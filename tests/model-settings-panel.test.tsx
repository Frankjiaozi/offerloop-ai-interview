// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settingsApiMock = vi.hoisted(() => ({
  settings: vi.fn(),
  saveSettings: vi.fn(),
  testSettings: vi.fn(),
}));

vi.mock("@/lib/api/settings", () => ({
  settingsApi: settingsApiMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";

describe("模型设置页", () => {
  beforeEach(() => {
    settingsApiMock.settings.mockResolvedValue({
      provider: "openai-compatible",
      wireApi: "responses",
      baseUrl: "http://127.0.0.1:57321/v1",
      model: "deepseek-v4.1-flash",
      maxTokens: 2400,
      timeoutMs: 30000,
      speechLanguage: "zh-CN",
      hasApiKey: false,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("选择 DeepSeek 官方时带出官方地址、协议和默认模型", async () => {
    render(<ModelSettingsPanel />);

    const deepseek = await screen.findByRole("button", {
      name: "DeepSeek 官方",
    });
    fireEvent.click(deepseek);

    expect(screen.getByDisplayValue("https://api.deepseek.com")).toBeTruthy();
    expect(screen.getByDisplayValue("deepseek-flash")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Responses" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/官方默认使用 Responses API/)).toBeTruthy();
  });

  it("DeepSeek 最大输出 Token 可以填写 100000 并提交契约内参数", async () => {
    settingsApiMock.saveSettings.mockResolvedValue({
      settings: {
        provider: "deepseek",
        wireApi: "responses",
        baseUrl: "https://api.deepseek.com",
        model: "deepseek-flash",
        maxTokens: 100_000,
        timeoutMs: 30000,
        speechLanguage: "zh-CN",
        hasApiKey: false,
      },
      restartRequired: false,
      message: "模型设置已保存",
    });
    render(<ModelSettingsPanel />);

    fireEvent.click(
      await screen.findByRole("button", { name: "DeepSeek 官方" }),
    );
    const maxTokens = screen.getByDisplayValue("2400");
    expect(maxTokens.getAttribute("max")).toBe("384000");
    fireEvent.change(maxTokens, { target: { value: "100000" } });
    fireEvent.click(
      screen.getAllByRole("button", { name: "保存设置" })[0],
    );

    await waitFor(() =>
      expect(settingsApiMock.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "deepseek",
          maxTokens: 100_000,
        }),
      ),
    );
  });
});
