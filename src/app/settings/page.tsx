"use client";

import { LockKeyhole, ServerCog } from "lucide-react";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import { SpeechSettingsPanel } from "@/components/speech-settings-panel";

export default function SettingsPage() {
  return (
    <div className="page-container rise-in workspace-page settings-page">
      <header className="workspace-page-heading">
        <div>
          <span className="workspace-kicker">
            <ServerCog size={13} />
            SYSTEM SETTINGS
          </span>
          <h1>模型设置</h1>
          <p>
            配置离线规则引擎、OpenAI-compatible 模型和阿里云语音识别。
            所有密钥只发送到本机后端，并写入被 Git 忽略的 .env.local。
          </p>
        </div>
        <span className="workspace-state-pill">
          <LockKeyhole size={14} />
          本机管理员
        </span>
      </header>

      <div className="settings-admin-note">
        <LockKeyhole size={15} />
        <span>
          这是单机管理入口。修改配置会影响当前服务的模型与语音能力，
          保存后通常需要重启开发服务器才会完全生效。
        </span>
        <nav aria-label="设置分区">
          <a href="#model-settings">模型配置</a>
          <a href="#speech">语音识别</a>
        </nav>
      </div>

      <ModelSettingsPanel />
      <SpeechSettingsPanel />
    </div>
  );
}
