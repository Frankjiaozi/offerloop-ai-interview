"use client";

import { ServerCog } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import { SpeechSettingsPanel } from "@/components/speech-settings-panel";

export default function SettingsPage() {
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
        </div>

        <ModelSettingsPanel />
        <SpeechSettingsPanel />
      </div>
    </AppShell>
  );
}
