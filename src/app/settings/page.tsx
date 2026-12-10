"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Save,
  ServerCog,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ProviderSettings,
  ProviderTestResult,
  UpdateProviderSettings,
} from "@/contracts";
import { api } from "@/lib/api";
import { AppShell } from "@/components/app-shell";
import { SpeechSettingsPanel } from "@/components/speech-settings-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function SettingsPage() {
  const [settings, setSettings] = useState<ProviderSettings | null>(null);
  const [form, setForm] = useState<UpdateProviderSettings>({
    provider: "openai-compatible",
    wireApi: "responses",
    baseUrl: "http://127.0.0.1:57321/v1",
    model: "deepseek-v4.1-flash",
    maxTokens: 2400,
    timeoutMs: 30000,
    speechLanguage: "zh-CN",
    clearApiKey: false,
  });
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);

  useEffect(() => {
    api
      .settings()
      .then((data) => {
        setSettings(data);
        setForm({
          provider: data.provider,
          wireApi: data.wireApi,
          baseUrl: data.baseUrl,
          model: data.model,
          maxTokens: data.maxTokens,
          timeoutMs: data.timeoutMs,
          speechLanguage: data.speechLanguage,
          clearApiKey: false,
        });
      })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, []);

  function requestPayload(): UpdateProviderSettings {
    return {
      ...form,
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
    };
  }

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await api.testSettings(requestPayload()));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "连接测试失败");
    } finally {
      setTesting(false);
    }
  }

  async function saveSettings() {
    setSaving(true);
    try {
      const result = await api.saveSettings(requestPayload());
      setSettings(result.settings);
      setApiKey("");
      setRestartRequired(result.restartRequired);
      toast.success(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "设置保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="page-container rise-in">
        <div className="page-header">
          <div>
            <span className="page-eyebrow">
              <ServerCog size={12} />
              System settings
            </span>
            <h1 className="page-title">模型设置</h1>
            <p className="page-subtitle">
              在系统内配置离线规则引擎、OpenAI-compatible 模型和阿里云语音识别。
              所有密钥只发送到本机后端，并写入被 Git 忽略的 .env.local。
            </p>
          </div>
          {settings?.hasApiKey ? (
            <Badge tone="accent">
              <ShieldCheck size={12} />
              已配置密钥
            </Badge>
          ) : (
            <Badge tone="signal">
              <KeyRound size={12} />
              尚未配置密钥
            </Badge>
          )}
        </div>

        {loading ? (
          <div className="panel empty-state">
            <p>正在读取模型配置……</p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="panel form-section mt-0">
              <div className="form-label">推理提供方</div>
              <div className="segmented">
                <button
                  type="button"
                  className={`segment ${
                    form.provider === "mock" ? "active" : ""
                  }`}
                  aria-pressed={form.provider === "mock"}
                  onClick={() =>
                    setForm((current) => ({ ...current, provider: "mock" }))
                  }
                >
                  离线规则引擎
                </button>
                <button
                  type="button"
                  className={`segment ${
                    form.provider === "openai-compatible" ? "active" : ""
                  }`}
                  aria-pressed={form.provider === "openai-compatible"}
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      provider: "openai-compatible",
                    }))
                  }
                >
                  OpenCode Go / 兼容接口
                </button>
              </div>

              <div className="mt-6">
                <div className="form-label">接口协议</div>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segment ${
                      form.wireApi === "responses" ? "active" : ""
                    }`}
                    aria-pressed={form.wireApi === "responses"}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        wireApi: "responses",
                      }))
                    }
                  >
                    Responses（OpenCode Go）
                  </button>
                  <button
                    type="button"
                    className={`segment ${
                      form.wireApi === "chat-completions" ? "active" : ""
                    }`}
                    aria-pressed={form.wireApi === "chat-completions"}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        wireApi: "chat-completions",
                      }))
                    }
                  >
                    Chat Completions
                  </button>
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="form-label">Base URL</span>
                  <input
                    className="text-input"
                    value={form.baseUrl}
                    disabled={form.provider === "mock"}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        baseUrl: event.target.value,
                      }))
                    }
                    placeholder="http://127.0.0.1:57321/v1"
                  />
                </label>
                <label className="block">
                  <span className="form-label">模型名称</span>
                  <input
                    className="text-input"
                    value={form.model}
                    disabled={form.provider === "mock"}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        model: event.target.value,
                      }))
                    }
                    placeholder="deepseek-v4.1-flash"
                  />
                </label>
              </div>

              <label className="mt-4 block">
                <span className="form-label">API Key</span>
                <div className="relative">
                  <input
                    className="text-input pr-12"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    disabled={form.provider === "mock"}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder={
                      settings?.hasApiKey
                        ? "已配置，留空表示不修改"
                        : "输入 OpenCode Go Token"
                    }
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                    onClick={() => setShowKey((current) => !current)}
                    aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
                  >
                    {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {settings?.hasApiKey && (
                <label className="mt-3 flex items-center gap-2 text-xs text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={form.clearApiKey}
                    disabled={form.provider === "mock"}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        clearApiKey: event.target.checked,
                      }))
                    }
                  />
                  删除当前已保存的 API Key
                </label>
              )}

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="form-label">最大输出 Token</span>
                  <input
                    className="text-input"
                    type="number"
                    min={128}
                    max={8192}
                    value={form.maxTokens}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        maxTokens: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label className="block">
                  <span className="form-label">超时（毫秒）</span>
                  <input
                    className="text-input"
                    type="number"
                    min={5000}
                    max={120000}
                    step={1000}
                    value={form.timeoutMs}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        timeoutMs: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label className="block">
                  <span className="form-label">语音语言</span>
                  <input
                    className="text-input"
                    value={form.speechLanguage}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        speechLanguage: event.target.value,
                      }))
                    }
                    placeholder="zh-CN"
                  />
                </label>
              </div>

              <div className="mt-7 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={testConnection}
                  disabled={testing}
                >
                  {testing ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Wifi size={16} />
                  )}
                  {testing ? "正在测试" : "测试连接"}
                </Button>
                <Button onClick={saveSettings} disabled={saving}>
                  {saving ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}
                  {saving ? "正在保存" : "保存设置"}
                </Button>
              </div>

              {testResult && (
                <div
                  className={`mt-5 rounded-2xl border p-4 text-sm leading-6 ${
                    testResult.ok
                      ? "border-[rgba(20,107,79,0.16)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "border-[rgba(181,73,63,0.18)] bg-[var(--danger-soft)] text-[var(--danger)]"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {testResult.ok ? (
                      <CheckCircle2 size={16} />
                    ) : (
                      <TriangleAlert size={16} />
                    )}
                    {testResult.message}
                  </div>
                  {testResult.ok && (
                    <div className="mt-1 text-xs opacity-75">
                      实测延迟：{testResult.latencyMs} ms
                    </div>
                  )}
                </div>
              )}
            </section>

            <aside className="space-y-4">
              <section className="panel-strong p-5">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Sparkles size={17} className="text-[var(--accent)]" />
                  当前状态
                </div>
                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">运行提供方</dt>
                    <dd className="font-bold">
                      {settings?.provider === "openai-compatible"
                        ? settings.wireApi === "responses"
                          ? "OpenCode Go / Responses"
                          : "OpenAI-compatible / Chat"
                        : "离线规则"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">密钥状态</dt>
                    <dd className="font-bold">
                      {settings?.hasApiKey ? "已配置" : "未配置"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">模型</dt>
                    <dd className="max-w-[170px] truncate font-bold">
                      {settings?.model}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">配置文件</dt>
                    <dd className="font-bold">.env.local</dd>
                  </div>
                </dl>
              </section>

              <section className="panel p-5">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ShieldCheck size={16} className="text-[var(--accent)]" />
                  安全说明
                </div>
                <ul className="mt-3 space-y-2 pl-4 text-[11px] leading-5 text-[var(--muted)]">
                  <li>密钥不会返回到浏览器。</li>
                  <li>密钥只保存在本机 .env.local。</li>
                  <li>该文件已被 Git 忽略。</li>
                  <li>不要把密钥写入 Dockerfile 或文档。</li>
                </ul>
              </section>

              <section className="rounded-2xl border border-[rgba(238,139,70,0.18)] bg-[var(--signal-soft)] p-4 text-xs leading-6 text-[#88411d]">
                <TriangleAlert size={15} className="mb-1 inline-block" />
                保存设置后需要重启开发服务才会生效。当前页面会保留已保存的密钥，
                但不会显示原文。
              </section>

              {restartRequired && (
                <div className="rounded-2xl border border-[var(--line)] bg-white/65 p-4 text-xs leading-6 text-[var(--ink-soft)]">
                  已写入配置。请停止当前服务，然后重新执行：
                  <code className="mt-2 block rounded-lg bg-black/5 px-3 py-2 font-mono">
                    pnpm dev
                  </code>
                </div>
              )}
            </aside>
          </div>
        )}
        <SpeechSettingsPanel />
      </div>
    </AppShell>
  );
}
