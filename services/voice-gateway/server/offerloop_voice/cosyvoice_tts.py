from __future__ import annotations

import asyncio
import threading
from collections.abc import AsyncGenerator, Iterator
from dataclasses import dataclass, field
from typing import Any, Protocol, cast

from dashscope import Client as DashScopeClient
from loguru import logger
from pipecat.frames.frames import ErrorFrame, Frame, TTSAudioRawFrame
from pipecat.services.settings import TTSSettings
from pipecat.services.tts_service import TTSService
from pipecat.utils.types import NOT_GIVEN, NotGiven

from .cosyvoice_config import CosyVoiceConfig

ALLOWED_SAMPLE_RATES = {8000, 16000, 22050, 24000, 44100, 48000}


class _SynthesisSession(Protocol):
    def start(self) -> Any: ...

    def send_text(self, text: str) -> None: ...

    def stop(self) -> None: ...

    def cancel(self) -> None: ...

    def events(self) -> Iterator[Any]: ...

    def close(self) -> None: ...


@dataclass
class CosyVoiceTTSSettings(TTSSettings):
    sample_rate: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    volume: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    speech_rate: float | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    pitch_rate: float | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    cancel_timeout_seconds: float | NotGiven = field(default_factory=lambda: NOT_GIVEN)


def _error_text(error: Exception) -> str:
    detail = getattr(error, "message", None) or str(error)
    detail = " ".join(str(detail).split())
    return f"CosyVoice TTS failed: {detail[:240]}" if detail else "CosyVoice TTS failed."


class _CosyVoiceSynthesisTask:
    """Run one blocking DashScope WebSocket synthesis away from asyncio."""

    def __init__(
        self,
        *,
        text: str,
        tts: Any,
        connect_kwargs: dict[str, Any],
        cancel_timeout_seconds: float,
        loop: asyncio.AbstractEventLoop,
        initial_session: _SynthesisSession | None = None,
    ) -> None:
        self._text = text
        self._tts = tts
        self._connect_kwargs = connect_kwargs
        self._cancel_timeout_seconds = cancel_timeout_seconds
        self._loop = loop
        self._initial_session = initial_session
        self.events: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()
        self._cancelled = threading.Event()
        self._started = threading.Event()
        self._done = threading.Event()
        self._session: _SynthesisSession | None = None
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        self._thread = threading.Thread(
            target=self._run,
            name="offerloop-cosyvoice-tts",
            daemon=True,
        )
        self._thread.start()

    def _emit(self, kind: str, payload: Any = None) -> None:
        if self._cancelled.is_set() or self._loop.is_closed():
            return
        try:
            self._loop.call_soon_threadsafe(self.events.put_nowait, (kind, payload))
        except RuntimeError:
            pass

    def _run(self) -> None:
        session: _SynthesisSession | None = None
        try:
            if self._initial_session is not None:
                session = self._initial_session
            else:
                session = cast(_SynthesisSession, self._tts.connect(**self._connect_kwargs))
            self._session = session
            if self._cancelled.is_set():
                session.close()
                return

            if self._initial_session is None:
                session.start()
            self._started.set()
            if self._cancelled.is_set():
                session.cancel()
                return

            session.send_text(self._text)
            session.stop()

            for item in session.events():
                if self._cancelled.is_set():
                    return
                if isinstance(item, (bytes, bytearray)) and item:
                    self._emit("audio", bytes(item))

            if not self._cancelled.is_set():
                self._emit("completed")
        except Exception as error:
            if not self._cancelled.is_set():
                logger.error("CosyVoice TTS failed: {}", type(error).__name__)
                self._emit("error", _error_text(error))
        finally:
            if session is not None:
                try:
                    session.close()
                except Exception:
                    pass
            self._session = None
            self._done.set()

    def _request_cancel(self, session: _SynthesisSession) -> None:
        try:
            if self._started.is_set():
                session.cancel()
            else:
                session.close()
        except Exception:
            try:
                session.close()
            except Exception:
                pass

    def wait_closed(self, timeout_seconds: float) -> bool:
        return self._done.wait(timeout_seconds)

    def cancel_and_wait(self, timeout_seconds: float | None = None) -> None:
        self._cancelled.set()
        session = self._session
        if session is not None:
            self._request_cancel(session)

        timeout = self._cancel_timeout_seconds if timeout_seconds is None else timeout_seconds
        if not self._done.wait(timeout):
            if session is not None:
                try:
                    session.close()
                except Exception:
                    pass
            self._done.wait(0.5)


class CosyVoiceTTSService(TTSService):
    Settings = CosyVoiceTTSSettings

    def __init__(
        self,
        *,
        config: CosyVoiceConfig,
        model: str = "cosyvoice-v3-flash",
        voice: str = "longanhuan_v3",
        sample_rate: int = 24000,
        volume: int = 50,
        speech_rate: float = 1.0,
        pitch_rate: float = 1.0,
        timeout_seconds: float = 15.0,
        cancel_timeout_seconds: float = 3.0,
        warmup_timeout_seconds: float = 3.0,
        settings: CosyVoiceTTSSettings | None = None,
        client: Any | None = None,
        **kwargs: Any,
    ) -> None:
        default_settings = self.Settings(
            model=model,
            voice=voice,
            language=None,
            sample_rate=sample_rate,
            volume=volume,
            speech_rate=speech_rate,
            pitch_rate=pitch_rate,
            cancel_timeout_seconds=cancel_timeout_seconds,
        )
        if settings is not None:
            default_settings.apply_update(settings)

        resolved_model = default_settings.model
        resolved_voice = default_settings.voice
        resolved_sample_rate = default_settings.sample_rate
        resolved_volume = default_settings.volume
        resolved_speech_rate = default_settings.speech_rate
        resolved_pitch_rate = default_settings.pitch_rate
        resolved_cancel_timeout = default_settings.cancel_timeout_seconds

        if not isinstance(resolved_model, str) or not resolved_model:
            raise ValueError("CosyVoice TTS model is required.")
        if not isinstance(resolved_voice, str) or not resolved_voice:
            raise ValueError("CosyVoice TTS voice is required.")
        if (
            not isinstance(resolved_sample_rate, int)
            or isinstance(resolved_sample_rate, bool)
            or resolved_sample_rate not in ALLOWED_SAMPLE_RATES
        ):
            raise ValueError("CosyVoice TTS sample_rate is not supported.")
        if (
            not isinstance(resolved_volume, int)
            or isinstance(resolved_volume, bool)
            or not 0 <= resolved_volume <= 100
        ):
            raise ValueError("CosyVoice TTS volume must be between 0 and 100.")
        if (
            not isinstance(resolved_speech_rate, (int, float))
            or isinstance(resolved_speech_rate, bool)
            or not 0.5 <= float(resolved_speech_rate) <= 2.0
        ):
            raise ValueError("CosyVoice TTS speech_rate must be between 0.5 and 2.0.")
        if (
            not isinstance(resolved_pitch_rate, (int, float))
            or isinstance(resolved_pitch_rate, bool)
            or not 0.5 <= float(resolved_pitch_rate) <= 2.0
        ):
            raise ValueError("CosyVoice TTS pitch_rate must be between 0.5 and 2.0.")
        if not isinstance(timeout_seconds, (int, float)) or isinstance(timeout_seconds, bool):
            raise ValueError("CosyVoice TTS timeout_seconds must be a number.")
        if not 1.0 <= float(timeout_seconds) <= 300.0:
            raise ValueError("CosyVoice TTS timeout_seconds must be between 1 and 300.")
        if (
            not isinstance(resolved_cancel_timeout, (int, float))
            or isinstance(resolved_cancel_timeout, bool)
            or not 0.1 <= float(resolved_cancel_timeout) <= 30.0
        ):
            raise ValueError("CosyVoice TTS cancel_timeout_seconds must be between 0.1 and 30.")
        if (
            not isinstance(warmup_timeout_seconds, (int, float))
            or isinstance(warmup_timeout_seconds, bool)
            or not 0.05 <= float(warmup_timeout_seconds) <= 60.0
        ):
            raise ValueError("CosyVoice TTS warmup_timeout_seconds must be between 0.05 and 60.")

        super().__init__(
            sample_rate=cast(int, resolved_sample_rate),
            push_start_frame=True,
            push_stop_frames=True,
            settings=default_settings,
            **kwargs,
        )
        self._config = config
        self._client = client or DashScopeClient(
            api_key=config.api_key,
            region=config.region,
            workspace=config.workspace,
            timeout=float(timeout_seconds),
            max_retries=0,
        )
        self._warm_session: _SynthesisSession | None = None
        self._warmup_timeout_seconds = float(warmup_timeout_seconds)
        self._warmup_attempted = False
        self._cleaned_up = False

    def _connection_options(self) -> tuple[dict[str, Any], float] | None:
        settings = cast(CosyVoiceTTSSettings, self._settings)
        model = settings.model
        voice = settings.voice
        sample_rate = settings.sample_rate
        volume = settings.volume
        speech_rate = settings.speech_rate
        pitch_rate = settings.pitch_rate
        cancel_timeout_seconds = settings.cancel_timeout_seconds

        if not all(
            (
                isinstance(model, str) and bool(model),
                isinstance(voice, str) and bool(voice),
                isinstance(sample_rate, int) and not isinstance(sample_rate, bool),
                isinstance(volume, int) and not isinstance(volume, bool),
                isinstance(speech_rate, (int, float)) and not isinstance(speech_rate, bool),
                isinstance(pitch_rate, (int, float)) and not isinstance(pitch_rate, bool),
                isinstance(cancel_timeout_seconds, (int, float))
                and not isinstance(cancel_timeout_seconds, bool),
            )
        ):
            return None

        return (
            {
                "model": cast(str, model),
                "voice": cast(str, voice),
                "format": "pcm",
                "sample_rate": cast(int, sample_rate),
                "volume": cast(int, volume),
                "rate": float(cast(float, speech_rate)),
                "pitch": float(cast(float, pitch_rate)),
            },
            float(cast(float, cancel_timeout_seconds)),
        )

    def _open_warm_session(self) -> _SynthesisSession:
        options = self._connection_options()
        if options is None:
            raise RuntimeError("CosyVoice TTS settings are incomplete.")
        connect_kwargs, _ = options
        session = cast(_SynthesisSession, self._client.audio.tts.connect(**connect_kwargs))
        try:
            session.start()
        except Exception:
            session.close()
            raise
        return session

    async def warm_up(self) -> None:
        if self._warmup_attempted:
            return
        self._warmup_attempted = True
        warmup = asyncio.ensure_future(asyncio.to_thread(self._open_warm_session))

        def close_late(done: asyncio.Future[_SynthesisSession]) -> None:
            if done.cancelled():
                return
            try:
                session = done.result()
            except Exception:
                return
            try:
                session.close()
            except Exception:
                pass

        try:
            session = await asyncio.wait_for(
                asyncio.shield(warmup),
                timeout=self._warmup_timeout_seconds,
            )
            if self._cleaned_up:
                await asyncio.to_thread(session.close)
                return
            self._warm_session = session
            logger.debug("CosyVoice TTS session prewarmed")
        except TimeoutError:
            logger.warning(
                "CosyVoice TTS prewarm timed out after {:.2f}s",
                self._warmup_timeout_seconds,
            )
            warmup.add_done_callback(close_late)
        except asyncio.CancelledError:
            warmup.add_done_callback(close_late)
            raise
        except Exception as error:
            logger.warning("CosyVoice TTS prewarm failed: {}", type(error).__name__)

    def _take_warm_session(self) -> _SynthesisSession | None:
        session = self._warm_session
        self._warm_session = None
        return session

    async def cleanup(self) -> None:
        self._cleaned_up = True
        session = self._take_warm_session()
        if session is not None:
            await asyncio.to_thread(session.close)
        await super().cleanup()

    def can_generate_metrics(self) -> bool:
        return True

    async def run_tts(
        self,
        text: str,
        context_id: str,
    ) -> AsyncGenerator[Frame | None, None]:
        options = self._connection_options()
        if options is None:
            yield ErrorFrame(error="CosyVoice TTS settings are incomplete.")
            return
        connect_kwargs, cancel_timeout_seconds = options
        sample_rate = cast(int, connect_kwargs["sample_rate"])

        task = _CosyVoiceSynthesisTask(
            text=text,
            tts=self._client.audio.tts,
            connect_kwargs=connect_kwargs,
            cancel_timeout_seconds=cancel_timeout_seconds,
            loop=asyncio.get_running_loop(),
            initial_session=self._take_warm_session(),
        )

        terminal = False
        try:
            task.start()
            await self.start_tts_usage_metrics(text)

            first_audio = True
            while True:
                kind, payload = await task.events.get()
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
                    terminal = True
                    break
                if kind == "error":
                    terminal = True
                    yield ErrorFrame(error=str(payload) if payload else "CosyVoice TTS failed.")
                    break
        finally:
            if terminal:
                closed = await asyncio.to_thread(
                    task.wait_closed,
                    cancel_timeout_seconds,
                )
                if not closed:
                    await asyncio.to_thread(task.cancel_and_wait)
            else:
                await asyncio.to_thread(task.cancel_and_wait)
            await self.stop_ttfb_metrics()
