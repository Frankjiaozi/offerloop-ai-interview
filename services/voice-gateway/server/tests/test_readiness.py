import os
import unittest
from unittest.mock import patch

from offerloop_voice.readiness import voice_provider_configuration_error


class VoiceReadinessTests(unittest.TestCase):
    def test_accepts_configured_aliyun_and_cosyvoice(self) -> None:
        with patch.dict(
            os.environ,
            {
                "VOICE_STT_PROVIDER": "aliyun",
                "VOICE_TTS_PROVIDER": "cosyvoice",
                "ALIYUN_NLS_REGION_ID": "cn-shanghai",
                "ALIYUN_NLS_APP_KEY": "test-app-key",
                "ALIYUN_ACCESS_KEY_ID": "test-access-key-id",
                "ALIYUN_ACCESS_KEY_SECRET": "test-access-key-secret",
                "DASHSCOPE_API_KEY": "sk-test",
            },
            clear=True,
        ):
            self.assertIsNone(voice_provider_configuration_error())

    def test_reports_missing_tts_key_without_exposing_values(self) -> None:
        with patch.dict(
            os.environ,
            {
                "VOICE_STT_PROVIDER": "aliyun",
                "VOICE_TTS_PROVIDER": "cosyvoice",
                "ALIYUN_NLS_APP_KEY": "test-app-key",
                "ALIYUN_ACCESS_KEY_ID": "test-access-key-id",
                "ALIYUN_ACCESS_KEY_SECRET": "test-access-key-secret",
            },
            clear=True,
        ):
            error = voice_provider_configuration_error()
            self.assertIsNotNone(error)
            assert error is not None
            self.assertIn("DASHSCOPE_API_KEY", error)
            self.assertNotIn("test-access-key-secret", error)

    def test_default_tts_provider_matches_contract_cosyvoice(self) -> None:
        with patch.dict(
            os.environ,
            {
                "ALIYUN_NLS_APP_KEY": "test-app-key",
                "ALIYUN_NLS_TOKEN": "short-lived-token",
            },
            clear=True,
        ):
            error = voice_provider_configuration_error()
            self.assertIsNotNone(error)
            assert error is not None
            self.assertIn("DASHSCOPE_API_KEY", error)

    def test_rejects_removed_local_stt_provider(self) -> None:
        with patch.dict(
            os.environ,
            {
                "VOICE_STT_PROVIDER": "sensevoice",
                "VOICE_TTS_PROVIDER": "cosyvoice",
                "DASHSCOPE_API_KEY": "sk-test",
            },
            clear=True,
        ):
            error = voice_provider_configuration_error()
            self.assertIsNotNone(error)
            assert error is not None
            self.assertIn("Unsupported VOICE_STT_PROVIDER", error)

    def test_rejects_removed_local_tts_provider(self) -> None:
        with patch.dict(
            os.environ,
            {
                "VOICE_STT_PROVIDER": "aliyun",
                "VOICE_TTS_PROVIDER": "kokoro",
                "ALIYUN_NLS_APP_KEY": "test-app-key",
                "ALIYUN_NLS_TOKEN": "short-lived-token",
            },
            clear=True,
        ):
            error = voice_provider_configuration_error()
            self.assertIsNotNone(error)
            assert error is not None
            self.assertIn("Unsupported VOICE_TTS_PROVIDER", error)


if __name__ == "__main__":
    unittest.main()
