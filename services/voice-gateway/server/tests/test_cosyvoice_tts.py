from __future__ import annotations

import asyncio
import os
import threading
import unittest
from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, patch

from pipecat.frames.frames import ErrorFrame, TTSAudioRawFrame

from offerloop_voice.cosyvoice_config import CosyVoiceConfig
from offerloop_voice.cosyvoice_tts import CosyVoiceTTSService

TEST_CONFIG = CosyVoiceConfig(api_key="sk-test")


class FakeSession:
    def __init__(self) -> None:
        self.started = False
        self.closed = False
        self.cancelled = False
        self.text = ""
        self.stopped = False

    def start(self) -> None:
        self.started = True

    def send_text(self, text: str) -> None:
        self.text = text

    def stop(self) -> None:
        self.stopped = True

    def cancel(self) -> None:
        self.cancelled = True

    def events(self) -> Iterator[Any]:
        yield b"\x01\x00\x02\x00"
        yield {"header": {"event": "result-generated"}}
        yield b"\x03\x00"

    def close(self) -> None:
        self.closed = True


class HangingSession(FakeSession):
    def __init__(self) -> None:
        super().__init__()
        self._release = threading.Event()

    def cancel(self) -> None:
        self.cancelled = True
        self._release.set()

    def events(self) -> Iterator[Any]:
        self._release.wait(2.0)
        if False:
            yield b""

    def close(self) -> None:
        self.closed = True
        self._release.set()


class FailingSession(FakeSession):
    def events(self) -> Iterator[Any]:
        raise RuntimeError("test synthesis failure")
        yield b""


class FakeTts:
    def __init__(self, session: FakeSession) -> None:
        self.session = session
        self.connect_kwargs: dict[str, Any] = {}
        self.connect_count = 0

    def connect(self, **kwargs: Any) -> FakeSession:
        self.connect_count += 1
        self.connect_kwargs = kwargs
        return self.session


class FailOnceFakeTts(FakeTts):
    def connect(self, **kwargs: Any) -> FakeSession:
        self.connect_count += 1
        if self.connect_count == 1:
            raise RuntimeError("temporary prewarm failure")
        self.connect_kwargs = kwargs
        return self.session


class BlockingStartSession(FakeSession):
    def __init__(self) -> None:
        super().__init__()
        self.entered_start = threading.Event()
        self.release_start = threading.Event()
        self.closed_event = threading.Event()

    def start(self) -> None:
        self.entered_start.set()
        self.release_start.wait(2.0)
        self.started = True

    def close(self) -> None:
        super().close()
        self.closed_event.set()
        self.release_start.set()


class SlowThenFastTts(FakeTts):
    def __init__(self, slow: BlockingStartSession, fast: FakeSession) -> None:
        super().__init__(fast)
        self.slow = slow

    def connect(self, **kwargs: Any) -> FakeSession:
        self.connect_count += 1
        self.connect_kwargs = kwargs
        if self.connect_count == 1:
            return self.slow
        return self.session


class FakeAudio:
    def __init__(self, tts: FakeTts) -> None:
        self.tts = tts


class FakeClient:
    def __init__(self, session: FakeSession) -> None:
        self.tts = FakeTts(session)
        self.audio = FakeAudio(self.tts)


class TestCosyVoiceConfig(unittest.TestCase):
    def test_requires_dashscope_api_key(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "DASHSCOPE_API_KEY"):
                CosyVoiceConfig.from_env()

    def test_loads_region_and_optional_workspace(self) -> None:
        with patch.dict(
            os.environ,
            {
                "DASHSCOPE_API_KEY": "sk-test",
                "COSYVOICE_REGION": "ap-southeast-1",
                "COSYVOICE_WORKSPACE": "workspace-1",
            },
            clear=True,
        ):
            config = CosyVoiceConfig.from_env()

        self.assertEqual(config.api_key, "sk-test")
        self.assertEqual(config.region, "ap-southeast-1")
        self.assertEqual(config.workspace, "workspace-1")


class TestCosyVoiceTTSAdapter(unittest.IsolatedAsyncioTestCase):
    def _service(
        self,
        session: FakeSession,
    ) -> tuple[CosyVoiceTTSService, FakeClient, AsyncMock]:
        client = FakeClient(session)
        service = CosyVoiceTTSService(config=TEST_CONFIG, client=client)
        usage_metrics = AsyncMock()
        service.start_tts_usage_metrics = usage_metrics
        service.stop_ttfb_metrics = AsyncMock()
        return service, client, usage_metrics

    async def test_streams_pcm_with_context_id_and_selected_voice(self) -> None:
        session = FakeSession()
        service, client, usage_metrics = self._service(session)

        frames = [frame async for frame in service.run_tts("你好", "reply-1")]

        audio_frames = [frame for frame in frames if isinstance(frame, TTSAudioRawFrame)]
        self.assertEqual(len(audio_frames), 2)
        self.assertEqual(audio_frames[0].audio, b"\x01\x00\x02\x00")
        self.assertEqual(audio_frames[1].audio, b"\x03\x00")
        self.assertTrue(all(frame.context_id == "reply-1" for frame in audio_frames))
        self.assertTrue(all(frame.sample_rate == 24000 for frame in audio_frames))
        self.assertTrue(session.started)
        self.assertEqual(session.text, "你好")
        self.assertTrue(session.stopped)
        self.assertTrue(session.closed)
        self.assertEqual(
            client.tts.connect_kwargs,
            {
                "model": "cosyvoice-v3-flash",
                "voice": "longanhuan_v3",
                "format": "pcm",
                "sample_rate": 24000,
                "volume": 50,
                "rate": 1.0,
                "pitch": 1.0,
            },
        )
        usage_metrics.assert_awaited_once_with("你好")

    async def test_warm_up_reuses_preconnected_session_for_first_reply(self) -> None:
        session = FakeSession()
        service, client, _ = self._service(session)

        await service.warm_up()

        self.assertEqual(client.tts.connect_count, 1)
        self.assertTrue(session.started)
        self.assertFalse(session.closed)

        frames = [frame async for frame in service.run_tts("预热后的首句", "reply-warm")]

        audio_frames = [frame for frame in frames if isinstance(frame, TTSAudioRawFrame)]
        self.assertEqual(len(audio_frames), 2)
        self.assertEqual(client.tts.connect_count, 1)
        self.assertEqual(session.text, "预热后的首句")
        self.assertTrue(session.closed)

    async def test_cleanup_closes_unused_prewarmed_session(self) -> None:
        session = FakeSession()
        service, _, _ = self._service(session)

        await service.warm_up()
        await service.cleanup()

        self.assertTrue(session.closed)

    async def test_prewarm_failure_falls_back_to_normal_connect(self) -> None:
        session = FakeSession()
        tts = FailOnceFakeTts(session)
        client = FakeClient(session)
        client.tts = tts
        client.audio = FakeAudio(tts)
        service = CosyVoiceTTSService(config=TEST_CONFIG, client=client)
        service.start_tts_usage_metrics = AsyncMock()
        service.stop_ttfb_metrics = AsyncMock()

        await service.warm_up()
        frames = [frame async for frame in service.run_tts("回退合成", "reply-fallback")]

        self.assertEqual(tts.connect_count, 2)
        self.assertTrue(any(isinstance(frame, TTSAudioRawFrame) for frame in frames))

    async def test_prewarm_timeout_falls_back_and_closes_late_session(self) -> None:
        slow = BlockingStartSession()
        fast = FakeSession()
        tts = SlowThenFastTts(slow, fast)
        client = FakeClient(fast)
        client.tts = tts
        client.audio = FakeAudio(tts)
        service = CosyVoiceTTSService(
            config=TEST_CONFIG,
            client=client,
            warmup_timeout_seconds=0.05,
        )
        service.start_tts_usage_metrics = AsyncMock()
        service.stop_ttfb_metrics = AsyncMock()

        try:
            await asyncio.wait_for(service.warm_up(), timeout=0.5)
            self.assertTrue(slow.entered_start.wait(0.5))

            frames = [frame async for frame in service.run_tts("超时回退", "reply-timeout")]
            self.assertEqual(tts.connect_count, 2)
            self.assertEqual(fast.text, "超时回退")
            self.assertTrue(any(isinstance(frame, TTSAudioRawFrame) for frame in frames))

            slow.release_start.set()
            self.assertTrue(await asyncio.to_thread(slow.closed_event.wait, 1.0))
        finally:
            slow.release_start.set()

    async def test_synthesis_failure_becomes_error_frame(self) -> None:
        session = FailingSession()
        service, _, _ = self._service(session)

        frames = [frame async for frame in service.run_tts("你好", "reply-2")]

        self.assertEqual(len(frames), 1)
        self.assertIsInstance(frames[0], ErrorFrame)
        error_frame = frames[0]
        assert isinstance(error_frame, ErrorFrame)
        self.assertIn("test synthesis failure", error_frame.error)

    async def test_cancellation_cancels_and_closes_session(self) -> None:
        session = HangingSession()
        service, _, _ = self._service(session)

        async def consume() -> None:
            async for _ in service.run_tts("继续说", "reply-3"):
                pass

        task = asyncio.create_task(consume())
        await asyncio.sleep(0.05)
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task

        self.assertTrue(session.cancelled)
        self.assertTrue(session.closed)

    def test_rejects_unsupported_voice_parameters(self) -> None:
        with self.assertRaisesRegex(ValueError, "speech_rate"):
            CosyVoiceTTSService(
                config=TEST_CONFIG,
                speech_rate=3.0,
                client=FakeClient(FakeSession()),
            )


if __name__ == "__main__":
    unittest.main()
