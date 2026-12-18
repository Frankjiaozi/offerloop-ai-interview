from __future__ import annotations

import asyncio
import functools
import json
import time
from collections.abc import AsyncGenerator, Callable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, cast

from loguru import logger
from nls import NlsSpeechTranscriber
from pipecat.frames.frames import (
    CancelFrame,
    EndFrame,
    Frame,
    InterimTranscriptionFrame,
    TranscriptionFrame,
)
from pipecat.processors.frame_processor import FrameProcessorSetup
from pipecat.services.settings import STTSettings
from pipecat.services.stt_service import STTService
from pipecat.transcriptions.language import Language
from pipecat.utils.time import time_now_iso8601
from pipecat.utils.types import NOT_GIVEN, NotGiven

from .aliyun_config import AliyunNlsConfig, AliyunNlsTokenProvider


@dataclass
class AliyunSTTSettings(STTSettings):
    enable_intermediate_result: bool | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    enable_punctuation_prediction: bool | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    enable_inverse_text_normalization: bool | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    start_timeout_seconds: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)
    stop_timeout_seconds: int | NotGiven = field(default_factory=lambda: NOT_GIVEN)


def _parse_message(message: str) -> dict[str, Any]:
    try:
        parsed = json.loads(message)
    except (TypeError, json.JSONDecodeError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _payload(message: str) -> dict[str, Any]:
    parsed = _parse_message(message)
    payload = parsed.get("payload", {})
    return payload if isinstance(payload, dict) else {}


def _error_text(message: str) -> str:
    parsed = _parse_message(message)
    header = parsed.get("header", {})
    payload = parsed.get("payload", {})
    detail = None
    if isinstance(payload, dict):
        detail = payload.get("status_message") or payload.get("message")
    if not detail and isinstance(header, dict):
        detail = header.get("status_message") or header.get("message")
    return f"Aliyun STT failed: {detail}" if detail else "Aliyun STT failed."


class AliyunRealtimeSTTService(STTService):
    Settings = AliyunSTTSettings

    def __init__(
        self,
        *,
        config: AliyunNlsConfig,
        token_provider: AliyunNlsTokenProvider,
        sample_rate: int = 16000,
        enable_intermediate_result: bool = True,
        enable_punctuation_prediction: bool = True,
        enable_inverse_text_normalization: bool = True,
        start_timeout_seconds: int = 10,
        stop_timeout_seconds: int = 2,
        settings: AliyunSTTSettings | None = None,
        **kwargs: Any,
    ) -> None:
        default_settings = self.Settings(
            model=None,
            language=Language.ZH_CN,
            enable_intermediate_result=enable_intermediate_result,
            enable_punctuation_prediction=enable_punctuation_prediction,
            enable_inverse_text_normalization=enable_inverse_text_normalization,
            start_timeout_seconds=start_timeout_seconds,
            stop_timeout_seconds=stop_timeout_seconds,
        )
        if settings is not None:
            default_settings.apply_update(settings)
        super().__init__(
            sample_rate=sample_rate,
            settings=default_settings,
            **kwargs,
        )
        self._config = config
        self._token_provider = token_provider
        self._loop: asyncio.AbstractEventLoop | None = None
        self._executor = ThreadPoolExecutor(
            max_workers=1,
            thread_name_prefix="aliyun-stt",
        )
        self._transcriber: NlsSpeechTranscriber | None = None
        self._connected = False
        self._connect_lock = asyncio.Lock()
        self._generation = 0
        self._seen_final_indexes: set[int] = set()
        self._last_interim_index: int | None = None
        self._last_interim_text = ""
        self._executor_shutdown = False
        self._next_connect_at = 0.0

    def can_generate_metrics(self) -> bool:
        return True

    async def setup(self, setup: FrameProcessorSetup) -> None:
        await super().setup(setup)
        self._loop = asyncio.get_running_loop()
        await self._connect()

    def _callback(self, generation: int, kind: str) -> Callable[..., None]:
        def handler(message: str = "", *_: Any) -> None:
            self._schedule_event(generation, kind, message)

        return handler

    def _schedule_event(self, generation: int, kind: str, message: str) -> None:
        if generation != self._generation:
            return
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        future = asyncio.run_coroutine_threadsafe(
            self._process_sdk_event(kind, message, generation),
            loop,
        )

        def report_error(done: Future[None]) -> None:
            if done.cancelled():
                return
            error = done.exception()
            if error is not None:
                logger.error(
                    "Aliyun STT callback processing failed: {}",
                    type(error).__name__,
                )

        future.add_done_callback(report_error)

    async def _connect(self) -> NlsSpeechTranscriber:
        async with self._connect_lock:
            if self._transcriber is not None and self._connected:
                return self._transcriber

            token = await self._run_blocking(self._token_provider.get_token)
            self._generation += 1
            generation = self._generation
            transcriber = NlsSpeechTranscriber(
                url=self._config.gateway_url,
                token=token,
                appkey=self._config.app_key,
                on_start=self._callback(generation, "start"),
                on_sentence_begin=self._callback(generation, "sentence_begin"),
                on_sentence_end=self._callback(generation, "sentence_end"),
                on_result_changed=self._callback(generation, "result_changed"),
                on_completed=self._callback(generation, "completed"),
                on_error=self._callback(generation, "error"),
                on_close=self._callback(generation, "close"),
            )
            self._transcriber = transcriber
            settings = cast(AliyunSTTSettings, self._settings)
            try:
                await self._run_blocking(
                    transcriber.start,
                    aformat="pcm",
                    sample_rate=self.send_sample_rate,
                    ch=1,
                    enable_intermediate_result=bool(settings.enable_intermediate_result),
                    enable_punctuation_prediction=bool(settings.enable_punctuation_prediction),
                    enable_inverse_text_normalization=bool(
                        settings.enable_inverse_text_normalization
                    ),
                    timeout=int(settings.start_timeout_seconds or 10),
                    ping_interval=8,
                )
            except Exception:
                self._token_provider.invalidate()
                self._next_connect_at = time.monotonic() + 1.0
                self._transcriber = None
                raise
            if generation != self._generation:
                await self._run_blocking(transcriber.shutdown)
                raise ConnectionError("Aliyun STT connection became stale during startup.")
            self._connected = True
            self._next_connect_at = 0.0
            self._seen_final_indexes.clear()
            self._last_interim_index = None
            self._last_interim_text = ""
            return transcriber

    async def _disconnect(self, *, graceful: bool) -> None:
        async with self._connect_lock:
            self._generation += 1
            transcriber = self._transcriber
            self._transcriber = None
            self._connected = False
        if transcriber is None:
            return
        if graceful:
            try:
                settings = cast(AliyunSTTSettings, self._settings)
                timeout = int(settings.stop_timeout_seconds or 2)
                await self._run_blocking(transcriber.stop, timeout)
            except Exception as error:
                logger.debug("Aliyun STT graceful stop ignored: {}", type(error).__name__)
        try:
            await self._run_blocking(transcriber.shutdown)
        except Exception as error:
            logger.debug("Aliyun STT shutdown ignored: {}", type(error).__name__)

    async def run_stt(self, audio: bytes) -> AsyncGenerator[Frame | None, None]:
        if self._transcriber is None and time.monotonic() < self._next_connect_at:
            if False:
                yield None
            return
        transcriber = await self._connect()
        try:
            await self._run_blocking(transcriber.send_audio, audio)
        except Exception:
            self._token_provider.invalidate()
            await self._disconnect(graceful=False)
            transcriber = await self._connect()
            await self._run_blocking(transcriber.send_audio, audio)
        if False:
            yield None

    async def _process_sdk_event(
        self,
        kind: str,
        message: str,
        generation: int | None = None,
    ) -> None:
        if generation is not None and generation != self._generation:
            return
        if kind == "start":
            return
        if kind == "sentence_begin":
            payload = _payload(message)
            index = payload.get("index")
            self._last_interim_index = index if isinstance(index, int) else None
            self._last_interim_text = ""
            return
        if kind == "result_changed":
            payload = _payload(message)
            text = str(payload.get("result") or "").strip()
            index = payload.get("index")
            if text and (text != self._last_interim_text or index != self._last_interim_index):
                self._last_interim_index = index if isinstance(index, int) else None
                self._last_interim_text = text
                await self.push_frame(
                    InterimTranscriptionFrame(
                        text,
                        self._user_id,
                        time_now_iso8601(),
                        Language.ZH_CN,
                        result=payload,
                    )
                )
            return
        if kind == "sentence_end":
            payload = _payload(message)
            text = str(payload.get("result") or "").strip()
            index = payload.get("index")
            final_index = index if isinstance(index, int) else None
            if text and (final_index is None or final_index not in self._seen_final_indexes):
                if final_index is not None:
                    self._seen_final_indexes.add(final_index)
                await self.emit_stt_usage_metrics()
                await self.push_frame(
                    TranscriptionFrame(
                        text,
                        self._user_id,
                        time_now_iso8601(),
                        Language.ZH_CN,
                        result=payload,
                    )
                )
            self._last_interim_index = None
            self._last_interim_text = ""
            return
        if kind == "error":
            self._token_provider.invalidate()
            self._next_connect_at = time.monotonic() + 1.0
            await self._disconnect(graceful=False)
            await self.push_error(error_msg=_error_text(message))
            return
        if kind in {"completed", "close"}:
            self._connected = False

    async def _run_blocking(
        self,
        function: Callable[..., Any],
        *args: Any,
        **kwargs: Any,
    ) -> Any:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            self._executor,
            functools.partial(function, *args, **kwargs),
        )

    async def stop(self, frame: EndFrame) -> None:
        await super().stop(frame)
        await self._disconnect(graceful=True)

    async def cancel(self, frame: CancelFrame) -> None:
        await super().cancel(frame)
        await self._disconnect(graceful=False)

    async def cleanup(self) -> None:
        await super().cleanup()
        await self._disconnect(graceful=False)
        if not self._executor_shutdown:
            self._executor_shutdown = True
            self._executor.shutdown(wait=False, cancel_futures=True)
