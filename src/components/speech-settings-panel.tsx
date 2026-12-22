"use client";

import { useEffect, useState } from "react";
import {
  AudioLines,
  KeyRound,
  LoaderCircle,
  Save,
  ShieldCheck,
  Trash2,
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
import { FormField } from "@/components/ui/form-field";
import { PasswordInput } from "@/components/ui/password-input";
import { ResultNotice } from "@/components/ui/result-notice";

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
      className="settings-card settings-speech-card scroll-mt-24"
      aria-labelledby="speech-settings-title"
    >
      <div className="settings-card-heading">
        <div>
          <span>
            <AudioLines size={13} />
            VOICE RECOGNITION
          </span>
          <h2 id="speech-settings-title">
              阿里云语音识别
          </h2>
          <p>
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
        <div className="settings-loading-line">
          正在读取语音配置……
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <FormField label="服务地域">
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
            </FormField>
            <FormField label="项目 AppKey">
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
            </FormField>
            <FormField label="AccessKey ID">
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
            </FormField>
            <FormField label="AccessKey Secret">
              <PasswordInput
                value={form.accessKeySecret}
                onChange={(accessKeySecret) =>
                  setForm((current) => ({
                    ...current,
                    accessKeySecret,
                  }))
                }
                visible={showAccessKeySecret}
                onToggleVisibility={() =>
                  setShowAccessKeySecret((current) => !current)
                }
                showLabel="显示 AccessKey Secret"
                hideLabel="隐藏 AccessKey Secret"
                ariaLabel="AccessKey Secret"
                disabled={form.clearCredentials}
                placeholder={
                  settings?.hasAccessKeySecret
                    ? "已配置，留空表示不修改"
                    : "只保存在本机 .env.local"
                }
                autoComplete="new-password"
              />
            </FormField>
          </div>

          {settings?.configured && (
            <label className="mt-4 flex items-center gap-2 text-xs text-muted">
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

          <p className="mt-3 text-[11px] leading-5 text-muted">
            测试会调用一次阿里云官方示例音频，按一句话识别计费，约
            0.0035 元/次；新用户免费额度以阿里云控制台为准。
          </p>

          {testResult && (
            <ResultNotice
              ok={testResult.ok}
              title={testResult.message}
              detail={`实测耗时：${testResult.latencyMs} ms`}
            />
          )}

          {restartRequired && (
            <div className="settings-restart-card">
              配置已写入。若当前进程通过系统环境变量覆盖了同名配置，请重启服务。
            </div>
          )}
        </>
      )}
    </section>
  );
}
