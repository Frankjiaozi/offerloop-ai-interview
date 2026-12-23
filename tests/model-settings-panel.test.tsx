// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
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
});
