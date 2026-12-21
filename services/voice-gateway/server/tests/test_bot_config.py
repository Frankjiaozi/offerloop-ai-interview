from __future__ import annotations

import asyncio
import os
import unittest
from unittest.mock import AsyncMock, patch

from pipecat.processors.frameworks.rtvi.processor import RTVIProcessor

import bot
from offerloop_voice.aliyun_config import AliyunNlsConfig, AliyunNlsTokenProvider

TEST_CONFIG = AliyunNlsConfig(app_key="test-app-key", region_id="cn-shanghai")


class VoiceProviderFactoryTests(unittest.TestCase):
    def test_removed_stt_provider_is_rejected(self) -> None:
        with patch.dict(os.environ, {"VOICE_STT_PROVIDER": "sensevoice"}, clear=False):
            with self.assertRaisesRegex(RuntimeError, "Use 'aliyun'"):
                bot.create_stt_service(TEST_CONFIG, AliyunNlsTokenProvider(token="test"))

    def test_removed_tts_provider_is_rejected(self) -> None:
        with patch.dict(os.environ, {"VOICE_TTS_PROVIDER": "kokoro"}, clear=False):
            with self.assertRaisesRegex(RuntimeError, "Use 'aliyun' or 'cosyvoice'"):
                bot.create_tts_service(TEST_CONFIG, AliyunNlsTokenProvider(token="test"))

    def test_nls_token_provider_is_shared_between_sessions(self) -> None:
        with patch.object(bot, "_aliyun_token_provider", None):
            with patch.dict(
                os.environ,
                {
                    "ALIYUN_NLS_TOKEN": "short-lived-token",
                },
                clear=False,
            ):
                first = bot.get_aliyun_token_provider()
                second = bot.get_aliyun_token_provider()

        self.assertIs(first, second)


class BotReadyGateTests(unittest.IsolatedAsyncioTestCase):
    async def test_bot_ready_waits_for_tts_prewarm(self) -> None:
        ready = asyncio.Event()
        processor = bot.PrewarmReadyRTVIProcessor(ready)

        with patch.object(RTVIProcessor, "set_bot_ready", new=AsyncMock()) as send_ready:
            ready_task = asyncio.create_task(processor.set_bot_ready())
            await asyncio.sleep(0.01)
            send_ready.assert_not_awaited()

            ready.set()
            await ready_task
            send_ready.assert_awaited_once()

    async def test_bot_ready_is_released_when_tts_prewarm_times_out(self) -> None:
        ready = asyncio.Event()
        processor = bot.PrewarmReadyRTVIProcessor(ready, timeout_seconds=0.01)

        with patch.object(RTVIProcessor, "set_bot_ready", new=AsyncMock()) as send_ready:
            await asyncio.wait_for(processor.set_bot_ready(), timeout=0.5)

        send_ready.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
