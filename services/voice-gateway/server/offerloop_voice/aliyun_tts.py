from __future__ import annotations

import asyncio
import json
import threading
from collections.abc import AsyncGenerator
from dataclasses import dataclass, field
from typing import Any, cast

from loguru import logger
from nls import NlsSpeechSynthesizer
from pipecat.frames.frames import ErrorFrame, Frame, TTSAudioRawFrame
from pipecat.services.settings import TTSSettings
from pipecat.services.tts_service import TTSService
from pipecat.utils.types import NOT_GIVEN, NotGiven

from .aliyun_config import AliyunNlsConfig, AliyunNlsTokenProvider

ALLOWED_AUDIO_FORMATS = {"pcm", "wav", "mp3"}
ALLOWED_SAMPLE_RATES = {8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000}


@dataclass
class AliyunTTSSettings(TTSSettings):
    audio_format: str | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    sample_rate: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    volume: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    speech_rate: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    pitch_rate: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    start_timeout_seconds: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    complete_timeout_seconds: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)


def _error_text(message: str) -> str:
    try:
        parsed = json.loads(message)
    except (TypeError, json.JSONDecodeError):
        return "Aliyun TTS returned an error."

    header = parsed.get("header", {}) if isinstance(parsed, dict) else {}
    payload = parsed.get("payload", {}) if isinstance(parsed, dict) else {}
    detail = (
        payload.get("status_message")
        or header.get("status_message")
        or payload.get("message")
        or header.get("message")
    )
    return f"Aliyun TTS failed: {detail}" if detail else "Aliyun TTS returned an error."


class _AliyunSynthesisTask:
    def __init__(
        self,
        *,
        text: str,
        config: AliyunNlsConfig,
        token_provider: AliyunNlsTokenProvider,
        voice: str,
        audio_format: str,
        sample_rate: int,
        volume: int,
        speech_rate: int,
        pitch_rate: int,
        start_timeout_seconds: int,
        complete_timeout_seconds: int,
        loop: asyncio.AbstractEventLoop,
    ) -> None:
        self._text = text
        self._config = config
        self._token_provider = token_provider
        self._voice = voice
        self._audio_format = audio_format
        self._sample_rate = sample_rate
        self._volume = volume
        self._speech_rate = speech_rate
        self._pitch_rate = pitch_rate
        self._start_timeout_seconds = start_timeout_seconds
        self._complete_timeout_seconds = complete_timeout_seconds
        self._loop = loop
        self.events: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()
        self._cancelled = threading.Event()
        self._start_finished = threading.Event()
        self._completed = threading.Event()
        self._synthesizer: NlsSpeechSynthesizer | None = None
        self._shutdown_lock = threading.Lock()
        self._closed = False

    def _emit(self, kind: str, payload: Any) -> None:
        if self._cancelled.is_set() or self._loop.is_closed():
            return
        self._loop.call_soon_threadsafe(self.events.put_nowait, (kind, payload))

    def _on_metainfo(self, message: str, *_: Any) -> None:
        self._emit("metainfo", message)

    def _on_data(self, audio: bytes, *_: Any) -> None:
        if audio:
            self._emit("audio", bytes(audio))

    def _on_completed(self, message: str, *_: Any) -> None:
        self._completed.set()
        self._emit("completed", message)

    def _on_error(self, message: str, *_: Any) -> None:
        self._emit("error", _error_text(message))

    def _on_close(self, *_: Any) -> None:
        if not self._completed.is_set():
            self._emit("closed", None)

    def start(self) -> bool:
        try:
            token = self._token_provider.get_token()
            synthesizer = NlsSpeechSynthesizer(
                url=self._config.gateway_url,
                token=token,
                appkey=self._config.app_key,
                on_metainfo=self._on_metainfo,
                on_data=self._on_data,
                on_completed=self._on_completed,
                on_error=self._on_error,
                on_close=self._on_close,
            )
            self._synthesizer = synthesizer
            synthesizer.start(
                text=self._text,
                voice=self._voice,
                aformat=self._audio_format,
                sample_rate=self._sample_rate,
                volume=self._volume,
                speech_rate=self._speech_rate,
                pitch_rate=self._pitch_rate,
                wait_complete=False,
                start_timeout=self._start_timeout_seconds,
                completed_timeout=self._complete_timeout_seconds,
            )
            return True
        except Exception as error:
            self._token_provider.invalidate()
            logger.error("Aliyun TTS start failed: {}", type(error).__name__)
            self._emit("error", "Aliyun TTS failed to start.")
            return False
        finally:
            self._start_finished.set()
            if self._cancelled.is_set():
                self._shutdown()

    def _shutdown(self) -> None:
        with self._shutdown_lock:
            if self._closed:
                return
            self._closed = True
            synthesizer = self._synthesizer
        if synthesizer is not None:
            try:
                synthesizer.shutdown()
            except Exception as error:
                logger.debug("Aliyun TTS shutdown ignored: {}", type(error).__name__)

    def cancel(self) -> None:
        self._cancelled.set()
        if self._start_finished.is_set():
            self._shutdown()


class AliyunTTSService(TTSService):
    Settings = AliyunTTSSettings

    def __init__(
        self,
        *,
        config: AliyunNlsConfig,
        token_provider: AliyunNlsTokenProvider,
        voice: str = "aiyu",
        sample_rate: int = 24000,
        volume: int = 50,
        speech_rate: int = 0,
        pitch_rate: int = 0,
        start_timeout_seconds: int = 10,
        complete_timeout_seconds: int = 60,
        warmup_timeout_seconds: float = 3.0,
        settings: AliyunTTSSettings | None = None,
        **kwargs: Any,
    ) -> None:
        default_settings = self.Settings(
            model=None,
            voice=voice,
            language=None,
            audio_format="pcm",
            sample_rate=sample_rate,
            volume=volume,
            speech_rate=speech_rate,
            pitch_rate=pitch_rate,
            start_timeout_seconds=start_timeout_seconds,
            complete_timeout_seconds=complete_timeout_seconds,
        )
        if settings is not None:
            default_settings.apply_update(settings)

        resolved_sample_rate = default_settings.sample_rate
        resolved_format = default_settings.audio_format
        resolved_volume = default_settings.volume
        resolved_speech_rate = default_settings.speech_rate
        resolved_pitch_rate = default_settings.pitch_rate
        if (
            not isinstance(resolved_sample_rate, int)
            or resolved_sample_rate not in ALLOWED_SAMPLE_RATES
        ):
            raise ValueError("Aliyun TTS sample_rate is not supported.")
        if not isinstance(resolved_format, str) or resolved_format not in ALLOWED_AUDIO_FORMATS:
            raise ValueError("Aliyun TTS audio_format must be pcm, wav, or mp3.")
        if not isinstance(resolved_volume, int) or not 0 <= resolved_volume <= 100:
            raise ValueError("Aliyun TTS volume must be between 0 and 100.")
        if not isinstance(resolved_speech_rate, int) or not -500 <= resolved_speech_rate <= 500:
            raise ValueError("Aliyun TTS speech_rate must be between -500 and 500.")
        if not isinstance(resolved_pitch_rate, int) or not -500 <= resolved_pitch_rate <= 500:
            raise ValueError("Aliyun TTS pitch_rate must be between -500 and 500.")
        if not isinstance(default_settings.voice, str) or not default_settings.voice:
            raise ValueError("Aliyun TTS voice is required.")
        if (
            not isinstance(warmup_timeout_seconds, (int, float))
            or isinstance(warmup_timeout_seconds, bool)
            or not 0.05 <= float(warmup_timeout_seconds) <= 60.0
        ):
            raise ValueError("Aliyun TTS warmup_timeout_seconds must be between 0.05 and 60.")

        super().__init__(
            sample_rate=resolved_sample_rate,
            push_start_frame=True,
            push_stop_frames=True,
            settings=default_settings,
            **kwargs,
        )
        self._config = config
        self._token_provider = token_provider
        self._warmup_timeout_seconds = float(warmup_timeout_seconds)
        self._warmup_attempted = False

    async def warm_up(self) -> None:
        """Fetch and cache the NLS token before the pipeline reports ready."""
        if self._warmup_attempted:
            return
        self._warmup_attempted = True
        try:
            await asyncio.wait_for(
                asyncio.to_thread(self._token_provider.get_token),
                timeout=self._warmup_timeout_seconds,
            )
        except TimeoutError:
            logger.warning(
                "Aliyun TTS token prewarm timed out after {:.2f}s",
                self._warmup_timeout_seconds,
            )
        except Exception as error:
            logger.warning("Aliyun TTS token prewarm failed: {}", type(error).__name__)

    def can_generate_metrics(self) -> bool:
        return True

    async def run_tts(
        self,
        text: str,
        context_id: str,
    ) -> AsyncGenerator[Frame | None, None]:
        settings = cast(AliyunTTSSettings, self._settings)
        voice = settings.voice
        audio_format = settings.audio_format
        sample_rate = settings.sample_rate
        volume = settings.volume
        speech_rate = settings.speech_rate
        pitch_rate = settings.pitch_rate
        start_timeout = settings.start_timeout_seconds
        complete_timeout = settings.complete_timeout_seconds
        if not all(
            isinstance(value, expected)
            for value, expected in (
                (voice, str),
                (audio_format, str),
                (sample_rate, int),
                (volume, int),
                (speech_rate, int),
                (pitch_rate, int),
                (start_timeout, int),
                (complete_timeout, int),
            )
        ):
            yield ErrorFrame(error="Aliyun TTS settings are incomplete.")
            return

        voice = cast(str, voice)
        audio_format = cast(str, audio_format)
        sample_rate = cast(int, sample_rate)
        volume = cast(int, volume)
        speech_rate = cast(int, speech_rate)
        pitch_rate = cast(int, pitch_rate)
        start_timeout = cast(int, start_timeout)
        complete_timeout = cast(int, complete_timeout)

        task = _AliyunSynthesisTask(
            text=text,
            config=self._config,
            token_provider=self._token_provider,
            voice=voice,
            audio_format=audio_format,
            sample_rate=sample_rate,
            volume=volume,
            speech_rate=speech_rate,
            pitch_rate=pitch_rate,
            start_timeout_seconds=start_timeout,
            complete_timeout_seconds=complete_timeout,
            loop=asyncio.get_running_loop(),
        )
        completed = False
        try:
            started = await asyncio.to_thread(task.start)
            if not started:
                yield ErrorFrame(error="Aliyun TTS failed to start.")
                return

            await self.start_tts_usage_metrics(text)
            first_audio = True
            while True:
                kind, payload = await task.events.get()
                if kind == "metainfo":
                    continue
                if kind == "audio":
                    if not isinstance(payload, bytes) or not payload:
                        continue
                    if first_audio:
                        await self.stop_ttfb_metrics()
                        first_audio = False
                    yield TTSAudioRawFrame(
                        audio=payload,
                        sample_rate=sample_rate,
                        num_channels=1,
                        context_id=context_id,
                    )
                    continue
                if kind == "completed":
                    completed = True
                    break
                if kind == "error":
                    yield ErrorFrame(error=str(payload) if payload else "Aliyun TTS failed.")
                    break
                if kind == "closed":
                    yield ErrorFrame(error="Aliyun TTS connection closed unexpectedly.")
                    break
        except asyncio.CancelledError:
            raise
        finally:
            if not completed:
                await asyncio.to_thread(task.cancel)
            await self.stop_ttfb_metrics()
