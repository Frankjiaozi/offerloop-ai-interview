import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DEEPSEEK_PROVIDER_DEFAULTS,
} from "@/contracts/settings";
import {
  getProviderSettings,
  saveProviderSettings,
  testProviderSettings,
} from "@/server/settings/service";
import {
  assertLocalSettingsAccess,
  assertLocalSpeechAccess,
} from "@/server/settings/access";
import {
  getSpeechSettings,
  resolveSpeechConfig,
  saveSpeechSettings,
} from "@/server/speech/settings";

const directories: string[] = [];

function createEnvFile(content: string) {
  const directory = mkdtempSync(path.join(tmpdir(), "offerloop-settings-"));
  directories.push(directory);
  const envPath = path.join(directory, ".env.local");
  writeFileSync(envPath, content, "utf8");
  return envPath;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

  it("DeepSeek provider 缺省读取官方地址、模型与 Responses 协议", () => {
    const envPath = createEnvFile(`
LLM_PROVIDER=deepseek
LLM_API_KEY=deepseek-secret
LLM_MAX_TOKENS=100000
`);
    const settings = getProviderSettings(envPath);

    expect(settings).toMatchObject({
      provider: "deepseek",
      wireApi: DEEPSEEK_PROVIDER_DEFAULTS.wireApi,
      baseUrl: DEEPSEEK_PROVIDER_DEFAULTS.baseUrl,
      model: DEEPSEEK_PROVIDER_DEFAULTS.model,
      maxTokens: 100_000,
      hasApiKey: true,
    });
    expect(JSON.stringify(settings)).not.toContain("deepseek-secret");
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

  it("DeepSeek 官方连接测试使用 Responses 端点和官方模型", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ output_text: "OK" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await testProviderSettings(
      {
        provider: "deepseek",
        wireApi: "responses",
        baseUrl: DEEPSEEK_PROVIDER_DEFAULTS.baseUrl,
        model: DEEPSEEK_PROVIDER_DEFAULTS.model,
        maxTokens: 1200,
        timeoutMs: 30000,
        speechLanguage: "zh-CN",
        apiKey: "deepseek-test-key",
        clearApiKey: false,
      },
      createEnvFile(""),
    );

    expect(result).toMatchObject({
      ok: true,
      provider: "deepseek",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.deepseek.com/responses",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer deepseek-test-key",
        }),
      }),
    );
    const body = JSON.parse(
      String(fetchMock.mock.calls[0][1]?.body),
    ) as { model?: string };
    expect(body.model).toBe("deepseek-flash");
  });

  it("模型设置写入接口默认只允许本机访问", () => {
    expect(() =>
      assertLocalSettingsAccess(new Request("http://localhost/api/settings")),
    ).not.toThrow();
    expect(() =>
      assertLocalSettingsAccess(new Request("https://example.com/api/settings")),
    ).toThrow("只允许在本机访问");
    expect(() =>
      assertLocalSettingsAccess(new Request("http://[::1]/api/settings")),
    ).not.toThrow();
    expect(() =>
      assertLocalSpeechAccess(
        new Request("https://example.com/api/speech/settings"),
      ),
    ).toThrow("只允许在本机访问");
  });

  it("生产环境不会用开发开关放开远程语音接口", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_REMOTE_SPEECH", "true");
    expect(() =>
      assertLocalSpeechAccess(
        new Request("https://example.com/api/speech/transcribe"),
      ),
    ).toThrow("语音接口只允许在本机访问");
  });

  it("阿里云语音配置脱敏保存，并保留未重新提交的密钥", () => {
    const envPath = createEnvFile("");
    const saved = saveSpeechSettings(
      {
        regionId: "cn-shanghai",
        appKey: "nls-app-1234",
        accessKeyId: "access-key-id-1234",
        accessKeySecret: "access-key-secret-1234",
        clearCredentials: false,
      },
      envPath,
    );
    expect(saved).toMatchObject({
      configured: true,
      appKeyHint: "••••1234",
      hasAccessKeyId: true,
    });
    expect(JSON.stringify(saved)).not.toContain("access-key-secret-1234");

    saveSpeechSettings(
      {
        regionId: "cn-beijing",
        clearCredentials: false,
      },
      envPath,
    );
    const content = readFileSync(envPath, "utf8");
    expect(content).toContain("ALIYUN_NLS_REGION_ID=cn-beijing");
    expect(content).toContain(
      "ALIYUN_ACCESS_KEY_SECRET=access-key-secret-1234",
    );
    expect(getSpeechSettings(envPath).configured).toBe(true);
    expect(resolveSpeechConfig(undefined, envPath)?.regionId).toBe(
      "cn-beijing",
    );
  });

  it("缺少必要密钥时拒绝保存阿里云语音配置", () => {
    const envPath = createEnvFile("");
    expect(() =>
      saveSpeechSettings(
        {
          regionId: "cn-shanghai",
          appKey: "app-key",
          clearCredentials: false,
        },
        envPath,
      ),
    ).toThrow("请完整填写");
  });
});
