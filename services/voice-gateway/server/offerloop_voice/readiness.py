from __future__ import annotations

import os

from .aliyun_config import AliyunNlsConfig
from .cosyvoice_config import CosyVoiceConfig


def _aliyun_credentials_configured() -> bool:
    if os.getenv("ALIYUN_NLS_TOKEN", "").strip():
        return True
    return bool(
        os.getenv("ALIYUN_ACCESS_KEY_ID", "").strip()
        and os.getenv("ALIYUN_ACCESS_KEY_SECRET", "").strip()
    )


def voice_provider_configuration_error() -> str | None:
    """Return a safe configuration summary without exposing credential values."""

    stt_provider = os.getenv("VOICE_STT_PROVIDER", "aliyun").strip().lower()
    tts_provider = os.getenv("VOICE_TTS_PROVIDER", "cosyvoice").strip().lower()
    try:
        if stt_provider == "aliyun":
            AliyunNlsConfig.from_env()
            if not _aliyun_credentials_configured():
                raise RuntimeError("Aliyun STT credentials are incomplete.")
        elif stt_provider != "sensevoice":
            raise RuntimeError(f"Unsupported VOICE_STT_PROVIDER={stt_provider!r}.")

        if tts_provider == "aliyun":
            AliyunNlsConfig.from_env()
            if not _aliyun_credentials_configured():
                raise RuntimeError("Aliyun TTS credentials are incomplete.")
        elif tts_provider == "cosyvoice":
            CosyVoiceConfig.from_env()
        elif tts_provider != "kokoro":
            raise RuntimeError(f"Unsupported VOICE_TTS_PROVIDER={tts_provider!r}.")
    except RuntimeError as error:
        return str(error)
    return None
