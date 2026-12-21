from __future__ import annotations

import asyncio
import json
import time
import unittest
from typing import Any
from unittest.mock import AsyncMock, patch

from pipecat.frames.frames import (
    InterimTranscriptionFrame,
    TranscriptionFrame,
    TTSAudioRawFrame,
)

from offerloop_voice.aliyun_config import AliyunNlsConfig, AliyunNlsTokenProvider
from offerloop_voice.aliyun_stt import AliyunRealtimeSTTService
from offerloop_voice.aliyun_tts import AliyunTTSService

TEST_CONFIG = AliyunNlsConfig(app_key="test-app-key", region_id="cn-shanghai")


class FakeTokenProvider(AliyunNlsTokenProvider):
    def __init__(self) -> None:
        super().__init__(token="test-token")


class SlowTokenProvider(AliyunNlsTokenProvider):
    def get_token(self) -> str:
        time.sleep(0.2)
        return "slow-token"


class TestTokenProvider(unittest.TestCase):
    def test_caches_and_invalidates_generated_token(self) -> None:
        provider = AliyunNlsTokenProvider(
            access_key_id="test-ak",
            access_key_secret="test-secret",
        )
        with patch(
            "offerloop_voice.aliyun_config.create_nls_token",
            return_value="generated-token",
        ) as create_token:
            self.assertEqual(provider.get_token(), "generated-token")
            self.assertEqual(provider.get_token(), "generated-token")
            create_token.assert_called_once()

            provider.invalidate()
            self.assertEqual(provider.get_token(), "generated-token")
            self.assertEqual(create_token.call_count, 2)


class TestAliyunSTTMapping(unittest.IsolatedAsyncioTestCase):
    async def test_interim_final_and_duplicate_final_events(self) -> None:
        service = AliyunRealtimeSTTService(
            config=TEST_CONFIG,
            token_provider=FakeTokenProvider(),
        )
        service.push_frame = AsyncMock()
        service.emit_stt_usage_metrics = AsyncMock()

        await service._process_sdk_event(
            "result_changed",
            json.dumps(
                {
                    "header": {"name": "TranscriptionResultChanged"},
                    "payload": {"index": 1, "result": "唯一"},
                }
            ),
        )
        await service._process_sdk_event(
            "sentence_end",
            json.dumps(
                {
                    "header": {"name": "SentenceEnd"},
                    "payload": {"index": 1, "result": "唯一键和幂等。"},
                }
            ),
        )
        await service._process_sdk_event(
            "sentence_end",
            json.dumps(
                {
                    "header": {"name": "SentenceEnd"},
                    "payload": {"index": 1, "result": "唯一键和幂等。"},
                }
            ),
        )

        frames = [call.args[0] for call in service.push_frame.await_args_list]
        self.assertEqual(len(frames), 2)
        self.assertIsInstance(frames[0], InterimTranscriptionFrame)
        self.assertEqual(frames[0].text, "唯一")
        self.assertIsInstance(frames[1], TranscriptionFrame)
        self.assertEqual(frames[1].text, "唯一键和幂等。")
        service.emit_stt_usage_metrics.assert_awaited_once()

    async def test_old_connection_callback_is_discarded(self) -> None:
        service = AliyunRealtimeSTTService(
            config=TEST_CONFIG,
            token_provider=FakeTokenProvider(),
        )
        service.push_frame = AsyncMock()
        service.emit_stt_usage_metrics = AsyncMock()
        service._generation = 2

        await service._process_sdk_event(
            "sentence_end",
            json.dumps(
                {
                    "header": {"name": "SentenceEnd"},
                    "payload": {"index": 1, "result": "旧连接结果。"},
                }
            ),
            generation=1,
        )

        service.push_frame.assert_not_awaited()


class FakeSynthesizer:
    instances: list[FakeSynthesizer] = []

    def __init__(self, **kwargs: Any) -> None:
        self.kwargs = kwargs
        self.shutdown_called = False
        self.__class__.instances.append(self)

    def start(self, **_: Any) -> bool:
        self.kwargs["on_data"](b"\x01\x00\x02\x00")
        self.kwargs["on_completed"]("{}")
        return True

    def shutdown(self) -> None:
        self.shutdown_called = True


class HangingSynthesizer(FakeSynthesizer):
    def start(self, **_: Any) -> bool:
        return True


class TestAliyunTTSAdapter(unittest.IsolatedAsyncioTestCase):
    def _service(self) -> AliyunTTSService:
        service = AliyunTTSService(
            config=TEST_CONFIG,
            token_provider=FakeTokenProvider(),
        )
        service.start_tts_usage_metrics = AsyncMock()
        service.stop_ttfb_metrics = AsyncMock()
        return service

    async def test_yields_audio_with_context_id(self) -> None:
        FakeSynthesizer.instances.clear()
        service = self._service()

        with patch(
            "offerloop_voice.aliyun_tts.NlsSpeechSynthesizer",
            FakeSynthesizer,
        ):
            frames = [frame async for frame in service.run_tts("你好", "reply-1")]

        self.assertEqual(len(frames), 1)
        self.assertIsInstance(frames[0], TTSAudioRawFrame)
        audio_frame = frames[0]
        assert isinstance(audio_frame, TTSAudioRawFrame)
        self.assertEqual(audio_frame.audio, b"\x01\x00\x02\x00")
        self.assertEqual(audio_frame.context_id, "reply-1")

    async def test_cancellation_shuts_down_synthesis_task(self) -> None:
        HangingSynthesizer.instances.clear()
        service = self._service()

        async def consume() -> None:
            async for _ in service.run_tts("你好", "reply-2"):
                pass

        with patch(
            "offerloop_voice.aliyun_tts.NlsSpeechSynthesizer",
            HangingSynthesizer,
        ):
            task = asyncio.create_task(consume())
            await asyncio.sleep(0.05)
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task

        self.assertTrue(HangingSynthesizer.instances[0].shutdown_called)

    async def test_token_prewarm_timeout_returns_without_blocking_ready(self) -> None:
        service = AliyunTTSService(
            config=TEST_CONFIG,
            token_provider=SlowTokenProvider(),
            warmup_timeout_seconds=0.05,
        )

        await asyncio.wait_for(service.warm_up(), timeout=0.1)


if __name__ == "__main__":
    unittest.main()
