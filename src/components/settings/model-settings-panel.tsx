"use client";

import { useEffect, useState } from "react";
import {
  KeyRound,
  LoaderCircle,
  Save,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEEPSEEK_PROVIDER_DEFAULTS,
  MAX_LLM_OUTPUT_TOKENS,
  OPENAI_COMPATIBLE_PROVIDER_DEFAULTS,
  type ProviderSettings,
  type ProviderTestResult,
  type UpdateProviderSettings,
} from "@/contracts/settings";
import { settingsApi } from "@/lib/api/settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { PasswordInput } from "@/components/ui/password-input";
import { ResultNotice } from "@/components/ui/result-notice";
import { SegmentedControl } from "@/components/ui/segmented-control";

const providerOptions = [
  { value: "mock", label: "离线规则引擎" },
  { value: "deepseek", label: "DeepSeek 官方" },
  { value: "openai-compatible", label: "OpenCode Go / 兼容接口" },
] as const;

const wireApiOptions = [
  { value: "responses", label: "Responses" },
  { value: "chat-completions", label: "Chat Completions" },
] as const;

export function ModelSettingsPanel() {
  const [settings, setSettings] = useState<ProviderSettings | null>(null);
  const [form, setForm] = useState<UpdateProviderSettings>({
    provider: "openai-compatible",
    wireApi: OPENAI_COMPATIBLE_PROVIDER_DEFAULTS.wireApi,
    baseUrl: OPENAI_COMPATIBLE_PROVIDER_DEFAULTS.baseUrl,
    model: OPENAI_COMPATIBLE_PROVIDER_DEFAULTS.model,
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
    settingsApi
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

  function changeProvider(provider: UpdateProviderSettings["provider"]) {
    setForm((current) => {
      if (provider === "mock") return { ...current, provider };
      const defaults =
        provider === "deepseek"
          ? DEEPSEEK_PROVIDER_DEFAULTS
          : OPENAI_COMPATIBLE_PROVIDER_DEFAULTS;
      return {
        ...current,
        provider,
        wireApi: defaults.wireApi,
        baseUrl: defaults.baseUrl,
        model: defaults.model,
      };
    });
  }

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await settingsApi.testSettings(requestPayload()));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "连接测试失败");
    } finally {
      setTesting(false);
    }
  }

  async function saveSettings() {
    setSaving(true);
    try {
      const result = await settingsApi.saveSettings(requestPayload());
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

  if (loading) {
    return (
      <EmptyState className="panel" description="正在读取模型配置……" />
    );
  }

  return (
    <div className="settings-model-layout">
      <section
        id="model-settings"
        className="settings-card settings-form-card scroll-mt-24"
      >
        <div className="settings-card-heading">
          <div>
            <span>MODEL PROVIDER</span>
            <h2>推理服务</h2>
            <p>配置模型协议、连接地址和生成参数。</p>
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

        <div className="form-label">推理提供方</div>
        <SegmentedControl
          ariaLabel="推理提供方"
          options={providerOptions}
          value={form.provider}
          onChange={changeProvider}
        />
        {form.provider === "deepseek" && (
          <p className="mt-2 text-xs leading-5 text-muted">
            DeepSeek 官方默认使用 Responses API，Base URL 为{" "}
            <code>{DEEPSEEK_PROVIDER_DEFAULTS.baseUrl}</code>，默认模型为{" "}
            <code>{DEEPSEEK_PROVIDER_DEFAULTS.model}</code>；也可填写{" "}
            <code>deepseek-v4-pro</code>。
          </p>
        )}

        <div className="mt-6">
          <div className="form-label">接口协议</div>
          <SegmentedControl
            ariaLabel="接口协议"
            options={wireApiOptions}
            value={form.wireApi}
            onChange={(wireApi) =>
              setForm((current) => ({ ...current, wireApi }))
            }
          />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <FormField label="Base URL">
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
              placeholder={
                form.provider === "deepseek"
                  ? DEEPSEEK_PROVIDER_DEFAULTS.baseUrl
                  : OPENAI_COMPATIBLE_PROVIDER_DEFAULTS.baseUrl
              }
            />
          </FormField>
          <FormField label="模型名称">
            <input
              className="text-input"
              value={form.model}
              list={
                form.provider === "deepseek"
                  ? "deepseek-model-options"
                  : undefined
              }
              disabled={form.provider === "mock"}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  model: event.target.value,
                }))
              }
              placeholder={
                form.provider === "deepseek"
                  ? DEEPSEEK_PROVIDER_DEFAULTS.model
                  : OPENAI_COMPATIBLE_PROVIDER_DEFAULTS.model
              }
            />
            {form.provider === "deepseek" && (
              <datalist id="deepseek-model-options">
                <option value="deepseek-flash" />
                <option value="deepseek-v4-pro" />
              </datalist>
            )}
          </FormField>
        </div>

        <FormField label="API Key" className="mt-4">
          <PasswordInput
            value={apiKey}
            onChange={setApiKey}
            visible={showKey}
            onToggleVisibility={() => setShowKey((current) => !current)}
            showLabel="显示 API Key"
            hideLabel="隐藏 API Key"
            ariaLabel="API Key"
            disabled={form.provider === "mock"}
            placeholder={
              settings?.hasApiKey
                ? "已配置，留空表示不修改"
                : form.provider === "deepseek"
                  ? "输入 DeepSeek API Key"
                  : "输入 OpenCode Go Token"
            }
            autoComplete="new-password"
          />
        </FormField>
        {settings?.hasApiKey && (
          <label className="mt-3 flex items-center gap-2 text-xs text-muted">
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
          <FormField label="最大输出 Token">
            <input
              className="text-input"
              type="number"
              min={128}
              max={MAX_LLM_OUTPUT_TOKENS}
              value={form.maxTokens}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  maxTokens: Number(event.target.value),
                }))
              }
            />
          </FormField>
          <FormField label="超时（毫秒）">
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
          </FormField>
          <FormField label="语音语言">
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
          </FormField>
        </div>

        <div className="settings-actions mt-7 flex flex-wrap gap-2">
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

        <div className="settings-mobile-actions" aria-label="模型设置快捷操作">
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
          <ResultNotice
            ok={testResult.ok}
            title={testResult.message}
            detail={
              testResult.ok
                ? `实测延迟：${testResult.latencyMs} ms`
                : undefined
            }
          />
        )}
      </section>

      <aside className="settings-side">
        <section className="settings-card settings-status-card">
          <div className="settings-side-title">
            <Sparkles size={17} className="text-accent" />
            当前状态
          </div>
          <dl>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">运行提供方</dt>
              <dd className="font-bold">
                {settings?.provider === "deepseek"
                  ? settings.wireApi === "responses"
                    ? "DeepSeek 官方 / Responses"
                    : "DeepSeek 官方 / Chat"
                  : settings?.provider === "openai-compatible"
                    ? settings.wireApi === "responses"
                      ? "OpenCode Go / Responses"
                      : "OpenAI-compatible / Chat"
                    : "离线规则"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">密钥状态</dt>
              <dd className="font-bold">
                {settings?.hasApiKey ? "已配置" : "未配置"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">模型</dt>
              <dd className="max-w-[170px] truncate font-bold">
                {settings?.model}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">配置文件</dt>
              <dd className="font-bold">.env.local</dd>
            </div>
          </dl>
        </section>

        <section className="settings-card settings-security-card">
          <div className="settings-side-title">
            <ShieldCheck size={16} className="text-accent" />
            安全说明
          </div>
          <ul>
            <li>密钥不会返回到浏览器。</li>
            <li>密钥只保存在本机 .env.local。</li>
            <li>该文件已被 Git 忽略。</li>
            <li>不要把密钥写入 Dockerfile 或文档。</li>
          </ul>
        </section>

        <section className="settings-warning-card">
          <TriangleAlert size={15} className="mb-1 inline-block" />
          保存设置后需要重启开发服务才会生效。当前页面会保留已保存的密钥，
          但不会显示原文。
        </section>

        {restartRequired && (
          <div className="settings-restart-card">
            已写入配置。请停止当前服务，然后重新执行：
            <code>
              pnpm dev
            </code>
          </div>
        )}
      </aside>
    </div>
  );
}
