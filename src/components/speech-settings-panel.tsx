"use client";

import { useEffect, useState } from "react";
import {
  AudioLines,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Save,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AliyunNlsRegion,
  SpeechSettings,
  SpeechTestResult,
  UpdateSpeechSettings,
} from "@/contracts/speech";
import { speechApi } from "@/lib/api/speech";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const REGION_OPTIONS: Array<{
  value: AliyunNlsRegion;
  label: string;
}> = [
  { value: "cn-shanghai", label: "华东 2（上海）" },
  { value: "cn-beijing", label: "华北 2（北京）" },
  { value: "cn-shenzhen", label: "华南 1（深圳）" },
];

interface SpeechForm {
  regionId: AliyunNlsRegion;
  appKey: string;
  accessKeyId: string;
  accessKeySecret: string;
  clearCredentials: boolean;
}

const EMPTY_FORM: SpeechForm = {
  regionId: "cn-shanghai",
  appKey: "",
  accessKeyId: "",
  accessKeySecret: "",
  clearCredentials: false,
};

export function SpeechSettingsPanel() {
  const [settings, setSettings] = useState<SpeechSettings | null>(null);
  const [form, setForm] = useState<SpeechForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showAccessKeySecret, setShowAccessKeySecret] = useState(false);
  const [testResult, setTestResult] = useState<SpeechTestResult | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);

  useEffect(() => {
    speechApi
      .speechSettings()
      .then((data) => {
        setSettings(data);
        setForm((current) => ({
          ...current,
          regionId: data.regionId,
        }));
      })
      .catch((error: Error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (window.location.hash === "#speech") {
      window.setTimeout(
        () =>
          document
            .getElementById("speech")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        120,
      );
    }
  }, []);

  function requestPayload(): UpdateSpeechSettings {
    return {
      regionId: form.regionId,
      clearCredentials: form.clearCredentials,
      ...(form.appKey.trim() ? { appKey: form.appKey.trim() } : {}),
      ...(form.accessKeyId.trim()
        ? { accessKeyId: form.accessKeyId.trim() }
        : {}),
      ...(form.accessKeySecret.trim()
        ? { accessKeySecret: form.accessKeySecret.trim() }
        : {}),
    };
  }

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await speechApi.testSpeechSettings(requestPayload()));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "语音链路测试失败");
    } finally {
      setTesting(false);
    }
  }

  async function saveSettings() {
    setSaving(true);
    try {
      const result = await speechApi.saveSpeechSettings(requestPayload());
      setSettings(result.settings);
      setForm({
        regionId: result.settings.regionId,
        appKey: "",
        accessKeyId: "",
        accessKeySecret: "",
        clearCredentials: false,
      });
      setRestartRequired(result.restartRequired);
      toast.success(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "语音配置保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      id="speech"
      className="panel mt-5 scroll-mt-24 p-5 sm:p-6"
      aria-labelledby="speech-settings-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <AudioLines size={18} className="text-[var(--accent)]" />
            <h2
              id="speech-settings-title"
              className="font-display text-2xl font-bold"
            >
              阿里云语音识别
            </h2>
          </div>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-[var(--muted)]">
            面试页录音后，由本机后端调用阿里云一句话识别。AccessKey
            不会发送到浏览器，录音也不会写入数据库。
          </p>
        </div>
        {settings?.configured ? (
          <Badge tone="accent">
            <ShieldCheck size={12} />
            已配置
          </Badge>
        ) : (
          <Badge tone="signal">
            <KeyRound size={12} />
            待配置
          </Badge>
        )}
      </div>

      {loading ? (
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-white/60 p-4 text-sm text-[var(--muted)]">
          正在读取语音配置……
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <label className="block">
              <span className="form-label">服务地域</span>
              <select
                className="text-input"
                value={form.regionId}
                disabled={form.clearCredentials}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    regionId: event.target.value as AliyunNlsRegion,
                  }))
                }
              >
                {REGION_OPTIONS.map((region) => (
                  <option key={region.value} value={region.value}>
                    {region.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="form-label">项目 AppKey</span>
              <input
                className="text-input"
                value={form.appKey}
                disabled={form.clearCredentials}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    appKey: event.target.value,
                  }))
                }
                placeholder={
                  settings?.hasAppKey
                    ? `已配置 ${settings.appKeyHint}，留空表示不修改`
                    : "在阿里云智能语音交互控制台创建项目后获取"
                }
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="form-label">AccessKey ID</span>
              <input
                className="text-input"
                value={form.accessKeyId}
                disabled={form.clearCredentials}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    accessKeyId: event.target.value,
                  }))
                }
                placeholder={
                  settings?.hasAccessKeyId
                    ? "已配置，留空表示不修改"
                    : "建议使用仅授予 NLS 权限的 RAM 用户"
                }
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="form-label">AccessKey Secret</span>
              <div className="relative">
                <input
                  className="text-input pr-12"
                  type={showAccessKeySecret ? "text" : "password"}
                  value={form.accessKeySecret}
                  disabled={form.clearCredentials}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      accessKeySecret: event.target.value,
                    }))
                  }
                  placeholder={
                    settings?.hasAccessKeySecret
                      ? "已配置，留空表示不修改"
                      : "只保存在本机 .env.local"
                  }
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  disabled={form.clearCredentials}
                  onClick={() =>
                    setShowAccessKeySecret((current) => !current)
                  }
                  aria-label={
                    showAccessKeySecret
                      ? "隐藏 AccessKey Secret"
                      : "显示 AccessKey Secret"
                  }
                >
                  {showAccessKeySecret ? (
                    <EyeOff size={16} />
                  ) : (
                    <Eye size={16} />
                  )}
                </button>
              </div>
            </label>
          </div>

          {settings?.configured && (
            <label className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={form.clearCredentials}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    clearCredentials: event.target.checked,
                  }))
                }
              />
              清除已保存的阿里云语音配置
            </label>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={testConnection}
              disabled={testing || saving || form.clearCredentials}
            >
              {testing ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Wifi size={16} />
              )}
              {testing ? "正在测试真实链路" : "测试语音链路"}
            </Button>
            <Button onClick={saveSettings} disabled={saving || testing}>
              {saving ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : form.clearCredentials ? (
                <Trash2 size={16} />
              ) : (
                <Save size={16} />
              )}
              {saving
                ? "正在保存"
                : form.clearCredentials
                  ? "清除语音配置"
                  : "保存语音配置"}
            </Button>
          </div>

          <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">
            测试会调用一次阿里云官方示例音频，按一句话识别计费，约
            0.0035 元/次；新用户免费额度以阿里云控制台为准。
          </p>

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
              <div className="mt-1 text-xs opacity-75">
                实测耗时：{testResult.latencyMs} ms
              </div>
            </div>
          )}

          {restartRequired && (
            <div className="mt-4 rounded-2xl border border-[var(--line)] bg-white/65 p-4 text-xs leading-6 text-[var(--ink-soft)]">
              配置已写入。若当前进程通过系统环境变量覆盖了同名配置，请重启服务。
            </div>
          )}
        </>
      )}
    </section>
  );
}
