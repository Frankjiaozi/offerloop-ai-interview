from __future__ import annotations

import os
from dataclasses import dataclass

SUPPORTED_REGIONS = {
    "cn-beijing",
    "ap-southeast-1",
    "cn-hongkong",
    "us-east-1",
    "eu-central-1",
    "ap-northeast-1",
}


@dataclass(frozen=True)
class CosyVoiceConfig:
    api_key: str
    region: str = "cn-beijing"
    workspace: str | None = None

    @classmethod
    def from_env(cls) -> CosyVoiceConfig:
        api_key = os.getenv("DASHSCOPE_API_KEY", "").strip()
        if not api_key:
            raise RuntimeError("DASHSCOPE_API_KEY is required when VOICE_TTS_PROVIDER=cosyvoice.")

        region = os.getenv("COSYVOICE_REGION", "cn-beijing").strip().lower()
        if region not in SUPPORTED_REGIONS:
            supported = ", ".join(sorted(SUPPORTED_REGIONS))
            raise RuntimeError(
                f"Unsupported COSYVOICE_REGION={region!r}. Supported values: {supported}."
            )

        workspace = os.getenv("COSYVOICE_WORKSPACE", "").strip() or None
        return cls(api_key=api_key, region=region, workspace=workspace)
