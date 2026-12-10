import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  getProviderSettings,
  saveProviderSettings,
  testProviderSettings,
} from "@/server/settings/service";
import { assertLocalSettingsAccess } from "@/server/settings/access";

const directories: string[] = [];

function createEnvFile(content: string) {
  const directory = mkdtempSync(path.join(tmpdir(), "offerloop-settings-"));
  directories.push(directory);
  const envPath = path.join(directory, ".env.local");
  writeFileSync(envPath, content, "utf8");
  return envPath;
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("可视化模型设置", () => {
  it("默认配置指向 OpenCode Go deepseek-v4.1-flash", () => {
    const envPath = createEnvFile("");
    const settings = getProviderSettings(envPath);
    expect(settings).toMatchObject({
      provider: "openai-compatible",
      wireApi: "responses",
      baseUrl: "http://127.0.0.1:57321/v1",
      model: "deepseek-v4.1-flash",
    });
  });

  it("读取配置时只返回密钥存在状态，不返回密钥原文", () => {
    const envPath = createEnvFile(`
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://example.com/v1
LLM_MODEL=test-model
LLM_API_KEY=secret-key
`);
    const settings = getProviderSettings(envPath);

    expect(settings.provider).toBe("openai-compatible");
    expect(settings.hasApiKey).toBe(true);
    expect(JSON.stringify(settings)).not.toContain("secret-key");
  });

  it("保存设置时保留未提交的新密钥，并能显式清除", () => {
    const envPath = createEnvFile(`
UNCHANGED=value
LLM_PROVIDER=mock
LLM_API_KEY=old-secret
`);
    saveProviderSettings(
      {
        provider: "openai-compatible",
        wireApi: "responses",
        baseUrl: "https://api.example.com/v1",
        model: "model-a",
        maxTokens: 900,
        timeoutMs: 20000,
        speechLanguage: "zh-CN",
        clearApiKey: false,
      },
      envPath,
    );

    let content = readFileSync(envPath, "utf8");
    expect(content).toContain("UNCHANGED=value");
    expect(content).toContain("LLM_API_KEY=old-secret");

    saveProviderSettings(
      {
        provider: "mock",
        wireApi: "responses",
        baseUrl: "https://api.example.com/v1",
        model: "model-a",
        maxTokens: 900,
        timeoutMs: 20000,
        speechLanguage: "zh-CN",
        clearApiKey: true,
      },
      envPath,
    );
    content = readFileSync(envPath, "utf8");
    expect(content).toContain("LLM_API_KEY=");
    expect(content).not.toContain("old-secret");
  });

  it("mock 模式无需密钥即可完成连接测试", async () => {
    const envPath = createEnvFile("");
    const result = await testProviderSettings(
      {
        provider: "mock",
        wireApi: "responses",
        baseUrl: "https://api.openai.com/v1",
        model: "unused",
        maxTokens: 1200,
        timeoutMs: 30000,
        speechLanguage: "zh-CN",
        clearApiKey: false,
      },
      envPath,
    );
    expect(result.ok).toBe(true);
  });

  it("模型设置写入接口默认只允许本机访问", () => {
    expect(() =>
      assertLocalSettingsAccess(new Request("http://localhost/api/settings")),
    ).not.toThrow();
    expect(() =>
      assertLocalSettingsAccess(new Request("https://example.com/api/settings")),
    ).toThrow("只允许在本机访问");
  });
});
