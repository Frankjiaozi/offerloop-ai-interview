#
# Copyright (c) 2024-2025, Daily
#
# SPDX-License-Identifier: BSD 2-Clause License
#

"""OfferLoop realtime voice gateway.

The gateway handles realtime transport, recognition, interruption and speech:

    SmallWebRTC -> Silero VAD -> Aliyun realtime STT
    -> Next.js interview turn (triggered by browser)
    -> CosyVoice TTS

Run with:

    uv run bot.py
"""

import asyncio
import os
from collections.abc import Mapping
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from fastapi import Request
from fastapi.responses import JSONResponse
from loguru import logger
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMContextFrame,
    LLMFullResponseEndFrame,
    LLMFullResponseStartFrame,
    LLMTextFrame,
    TTSAudioRawFrame,
)
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    AssistantTurnStoppedMessage,
    LLMContextAggregatorPair,
    LLMUserAggregatorParams,
    UserTurnStoppedMessage,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.processors.frameworks.rtvi.processor import RTVIProcessor
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.services.llm_service import LLMService
from pipecat.services.settings import LLMSettings
from pipecat.transports.base_transport import BaseTransport, TransportParams
from pipecat.turns.user_turn_strategies import UserTurnStrategies
from pipecat.workers.runner import WorkerRunner

from offerloop_voice.aliyun_config import AliyunNlsConfig, AliyunNlsTokenProvider
from offerloop_voice.aliyun_stt import AliyunRealtimeSTTService
from offerloop_voice.aliyun_tts import AliyunTTSService
from offerloop_voice.cosyvoice_config import CosyVoiceConfig
from offerloop_voice.cosyvoice_tts import CosyVoiceTTSService
from offerloop_voice.readiness import voice_provider_configuration_error
from offerloop_voice.realtime_sessions import (
    MAX_USER_TURN_CHARACTERS,
    UserTurnTooLongError,
    realtime_sessions,
)
from offerloop_voice.turn_pause import PausableSpeechTimeoutUserTurnStopStrategy

SERVER_DIR = Path(__file__).resolve().parent
REPO_ROOT = Path(__file__).resolve().parents[3]
TTS_PREWARM_TIMEOUT_SECONDS = 3.0
load_dotenv(SERVER_DIR / ".env", override=False)
load_dotenv(REPO_ROOT / ".env.local", override=False)


def _env_float(
    name: str,
    default: float,
    minimum: float,
    maximum: float,
) -> float:
    try:
        value = float(os.getenv(name, str(default)))
    except ValueError as error:
        raise RuntimeError(f"{name} must be a number.") from error
    if not minimum <= value <= maximum:
        raise RuntimeError(f"{name} must be between {minimum} and {maximum}.")
    return value


realtime_sessions.set_grace_seconds(
    _env_float("VOICE_SESSION_GRACE_SECONDS", 30.0, 5.0, 300.0)
)

_aliyun_token_provider: AliyunNlsTokenProvider | None = None


def get_aliyun_token_provider() -> AliyunNlsTokenProvider:
    """Share the short-lived NLS token cache across voice sessions."""
    global _aliyun_token_provider
    if _aliyun_token_provider is None:
        _aliyun_token_provider = AliyunNlsTokenProvider.from_env()
    return _aliyun_token_provider


def _env_int(
    name: str,
    default: int,
    minimum: int,
    maximum: int,
) -> int:
    try:
        value = int(os.getenv(name, str(default)))
    except ValueError as error:
        raise RuntimeError(f"{name} must be an integer.") from error
    if not minimum <= value <= maximum:
        raise RuntimeError(f"{name} must be between {minimum} and {maximum}.")
    return value


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def create_stt_service(
    config: AliyunNlsConfig,
    token_provider: AliyunNlsTokenProvider,
) -> AliyunRealtimeSTTService:
    provider = os.getenv("VOICE_STT_PROVIDER", "aliyun").strip().lower()

    if provider != "aliyun":
        raise RuntimeError(f"Unsupported VOICE_STT_PROVIDER={provider!r}. Use 'aliyun'.")

    return AliyunRealtimeSTTService(
        config=config,
        token_provider=token_provider,
        sample_rate=_env_int("ALIYUN_STT_SAMPLE_RATE", 16000, 8000, 48000),
        enable_intermediate_result=_env_bool(
            "ALIYUN_STT_ENABLE_INTERMEDIATE_RESULT",
            True,
        ),
        enable_punctuation_prediction=_env_bool(
            "ALIYUN_STT_ENABLE_PUNCTUATION",
            True,
        ),
        enable_inverse_text_normalization=_env_bool(
            "ALIYUN_STT_ENABLE_ITN",
            True,
        ),
        start_timeout_seconds=_env_int("ALIYUN_STT_START_TIMEOUT_SECONDS", 10, 1, 60),
        stop_timeout_seconds=_env_int("ALIYUN_STT_STOP_TIMEOUT_SECONDS", 2, 1, 30),
    )


def create_tts_service(
    config: AliyunNlsConfig,
    token_provider: AliyunNlsTokenProvider,
) -> AliyunTTSService | CosyVoiceTTSService:
    provider = os.getenv("VOICE_TTS_PROVIDER", "cosyvoice").strip().lower()

    if provider == "cosyvoice":
        return CosyVoiceTTSService(
            config=CosyVoiceConfig.from_env(),
            model=os.getenv("COSYVOICE_MODEL", "cosyvoice-v3-flash"),
            voice=os.getenv("COSYVOICE_VOICE", "longanhuan_v3"),
            sample_rate=_env_int("COSYVOICE_SAMPLE_RATE", 24000, 8000, 48000),
            volume=_env_int("COSYVOICE_VOLUME", 50, 0, 100),
            speech_rate=_env_float("COSYVOICE_SPEECH_RATE", 1.0, 0.5, 2.0),
            pitch_rate=_env_float("COSYVOICE_PITCH_RATE", 1.0, 0.5, 2.0),
            timeout_seconds=_env_float("COSYVOICE_TIMEOUT_SECONDS", 15.0, 1.0, 300.0),
            cancel_timeout_seconds=_env_float(
                "COSYVOICE_CANCEL_TIMEOUT_SECONDS",
                3.0,
                0.1,
                30.0,
            ),
            warmup_timeout_seconds=TTS_PREWARM_TIMEOUT_SECONDS,
        )

    if provider != "aliyun":
        raise RuntimeError(
            f"Unsupported VOICE_TTS_PROVIDER={provider!r}. Use 'aliyun' or 'cosyvoice'."
        )

    return AliyunTTSService(
        config=config,
        token_provider=token_provider,
        voice=os.getenv("ALIYUN_TTS_VOICE", "aiyu"),
        sample_rate=_env_int("ALIYUN_TTS_SAMPLE_RATE", 24000, 8000, 48000),
        volume=_env_int("ALIYUN_TTS_VOLUME", 50, 0, 100),
        speech_rate=_env_int("ALIYUN_TTS_SPEECH_RATE", 0, -500, 500),
        pitch_rate=_env_int("ALIYUN_TTS_PITCH_RATE", 0, -500, 500),
        start_timeout_seconds=_env_int("ALIYUN_TTS_START_TIMEOUT_SECONDS", 10, 1, 60),
        complete_timeout_seconds=_env_int(
            "ALIYUN_TTS_COMPLETE_TIMEOUT_SECONDS",
            60,
            1,
            300,
        ),
        warmup_timeout_seconds=TTS_PREWARM_TIMEOUT_SECONDS,
    )


class VoiceRelayService(LLMService):
    """Pass real interviewer replies into the TTS stage without a demo LLM."""

    def __init__(self):
        super().__init__(
            settings=LLMSettings(
                model="echo",
                system_instruction=None,
                temperature=None,
                max_tokens=None,
                top_p=None,
                top_k=None,
                frequency_penalty=None,
                presence_penalty=None,
                seed=None,
                filter_incomplete_user_turns=None,
                user_turn_completion_config=None,
                extensions=[],
            )
        )

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)

        # The browser submits the aggregated user turn to Next.js. The real
        # interviewer reply comes back through offerloop.speak below.
        if isinstance(frame, LLMContextFrame):
            return

        await self.push_frame(frame, direction)

    async def speak(self, text: str) -> None:
        """Push one complete interviewer reply through the TTS pipeline."""
        await self.push_frame(LLMFullResponseStartFrame())
        await self.push_frame(LLMTextFrame(text))
        await self.push_frame(LLMFullResponseEndFrame())


class PlaybackActivityObserver(FrameProcessor):
    """Report when audio for the current interviewer reply reaches output."""

    def __init__(self, on_audio_started) -> None:
        super().__init__()
        self._on_audio_started = on_audio_started

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if direction == FrameDirection.DOWNSTREAM and isinstance(frame, TTSAudioRawFrame):
            await self._on_audio_started()
        await self.push_frame(frame, direction)


class PrewarmReadyRTVIProcessor(RTVIProcessor):
    """Hold bot-ready until the TTS provider has finished warming up."""

    def __init__(
        self,
        tts_ready: asyncio.Event,
        timeout_seconds: float = TTS_PREWARM_TIMEOUT_SECONDS,
    ) -> None:
        super().__init__()
        self._tts_ready = tts_ready
        self._timeout_seconds = timeout_seconds

    async def set_bot_ready(self, about: Mapping[str, Any] | None = None) -> None:
        try:
            await asyncio.wait_for(
                self._tts_ready.wait(),
                timeout=self._timeout_seconds,
            )
        except TimeoutError:
            logger.warning(
                "TTS prewarm did not finish within {:.2f}s; reporting bot ready anyway",
                self._timeout_seconds,
            )
        await super().set_bot_ready(about)


class VoiceSessionController:
    def __init__(self, worker, runner, relay: VoiceRelayService, output) -> None:
        self._worker = worker
        self._runner = runner
        self._relay = relay
        self._output = output

    async def send_message(self, payload: dict[str, object]) -> None:
        await self._worker.rtvi.send_server_message(payload)

    async def stop_playback(self) -> None:
        processed = asyncio.get_running_loop().create_future()

        async def mark_processed(*_args) -> None:
            if not processed.done():
                processed.set_result(None)

        await self._output.queue_frame(
            InterruptionFrame(),
            callback=mark_processed,
        )
        try:
            await asyncio.wait_for(processed, timeout=2.0)
        except TimeoutError:
            logger.warning("Timed out while draining the previous audio output")

    async def start_playback(self, text: str) -> None:
        await self._relay.speak(text)

    async def cancel_worker(self) -> None:
        try:
            await self._runner.cancel()
        except Exception:
            logger.warning("Voice worker was already closed")


def _gateway_session_id(runner_args: RunnerArguments) -> str:
    body = getattr(runner_args, "body", None)
    if isinstance(body, dict):
        offerloop_session_id = body.get("offerloopSessionId")
        if (
            isinstance(offerloop_session_id, str)
            and 1 <= len(offerloop_session_id.strip()) <= 128
        ):
            return offerloop_session_id.strip()
    session_id = getattr(runner_args, "session_id", None)
    return session_id if isinstance(session_id, str) and session_id else "local-session"


GatewayInputMode = Literal["auto", "manual"]


def _gateway_input_mode(runner_args: RunnerArguments) -> GatewayInputMode:
    """Read the server-fixed mode from Pipecat's request_data body."""

    body = getattr(runner_args, "body", None)
    if not isinstance(body, dict):
        return "auto"
    value = body.get("inputMode", "auto")
    if value in {"auto", "manual"}:
        return value
    raise RuntimeError(f"Unsupported voice input mode: {value!r}")


def _allows_automatic_turn_controls(input_mode: GatewayInputMode) -> bool:
    """Manual input owns pause/submit in the page, not in the voice turn strategy."""

    return input_mode == "auto"


async def run_voice_pipeline(
    transport: BaseTransport,
    runner_args: RunnerArguments,
) -> None:
    logger.info("Starting OfferLoop voice gateway")

    aliyun_config = AliyunNlsConfig.from_env()
    token_provider = get_aliyun_token_provider()
    stt = create_stt_service(aliyun_config, token_provider)
    logger.info(f"Using STT provider: {os.getenv('VOICE_STT_PROVIDER', 'aliyun')}")

    tts = create_tts_service(aliyun_config, token_provider)
    logger.info(
        f"Using TTS provider: {os.getenv('VOICE_TTS_PROVIDER', 'cosyvoice')}"
    )
    tts_ready = asyncio.Event()
    tts_warmup_task = asyncio.create_task(tts.warm_up())
    tts_warmup_task.add_done_callback(lambda _task: tts_ready.set())

    relay = VoiceRelayService()
    context = LLMContext()
    session_id = _gateway_session_id(runner_args)
    input_mode = _gateway_input_mode(runner_args)
    playback = realtime_sessions.playback(session_id)
    playback_observer = PlaybackActivityObserver(playback.mark_audio_started)
    vad_params = VADParams(
        confidence=_env_float("VOICE_VAD_CONFIDENCE", 0.7, 0.0, 1.0),
        start_secs=_env_float("VOICE_VAD_START_SECS", 0.2, 0.0, 5.0),
        stop_secs=_env_float("VOICE_VAD_STOP_SECS", 0.8, 0.1, 10.0),
        min_volume=_env_float("VOICE_VAD_MIN_VOLUME", 0.6, 0.0, 1.0),
    )
    user_turn_pause_secs = _env_float(
        "VOICE_USER_TURN_PAUSE_SECS",
        3.0,
        0.1,
        10.0,
    )
    stop_strategy = PausableSpeechTimeoutUserTurnStopStrategy(
        user_speech_timeout=user_turn_pause_secs,
    )
    user_aggregator, assistant_aggregator = LLMContextAggregatorPair(
        context,
        user_params=LLMUserAggregatorParams(
            vad_analyzer=SileroVADAnalyzer(params=vad_params),
            # Smart Turn can treat a short mid-answer pause as a complete
            # interview answer. Use a silence timer instead: after VAD confirms
            # the user is quiet, wait three seconds for them to resume unless
            # the page explicitly pauses automatic submission.
            user_turn_strategies=UserTurnStrategies(
                stop=[stop_strategy],
            ),
            # Noise-only interruptions should not replay the previous reply.
            empty_user_turn=None,
        ),
    )

    transport_output = transport.output()
    pipeline = Pipeline(
        [
            transport.input(),
            stt,
            user_aggregator,
            relay,
            tts,
            playback_observer,
            transport_output,
            assistant_aggregator,
        ]
    )

    worker = PipelineWorker(
        pipeline,
        params=PipelineParams(
            enable_metrics=True,
            enable_usage_metrics=True,
        ),
        observers=[],
        rtvi_processor=PrewarmReadyRTVIProcessor(
            tts_ready,
            timeout_seconds=TTS_PREWARM_TIMEOUT_SECONDS,
        ),
    )

    runner = WorkerRunner(handle_sigint=runner_args.handle_sigint)
    await runner.add_workers(worker)
    controller = VoiceSessionController(worker, runner, relay, transport_output)

    @worker.rtvi.event_handler("on_client_message")
    async def on_client_message(rtvi, message):
        if message.type == "offerloop.pause-interview":
            data = message.data if isinstance(message.data, dict) else {}
            paused = data.get("paused")
            if paused is True:
                stop_strategy.pause_interview()
                await playback.pause_interview()
            elif paused is False:
                await stop_strategy.resume_interview()
                await playback.resume_interview()
            return
        if message.type == "offerloop.pause-turn":
            if not _allows_automatic_turn_controls(input_mode):
                return
            data = message.data if isinstance(message.data, dict) else {}
            paused = data.get("paused")
            if paused is True:
                stop_strategy.pause()
            elif paused is False:
                await stop_strategy.resume()
            return
        if message.type != "offerloop.speak":
            return
        await realtime_sessions.handle_speak(
            session_id,
            message.data,
            input_mode=input_mode,
        )

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("Client connected")
        await realtime_sessions.attach(session_id, controller)

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("Client disconnected")
        # WebRTC may disappear during a page refresh or short network loss.
        # Keep the logical session until reconnect or the gateway grace timer.
        await realtime_sessions.disconnected(session_id, controller)

    @user_aggregator.event_handler("on_user_turn_started")
    async def on_user_turn_started(aggregator, strategy):
        if not _allows_automatic_turn_controls(input_mode):
            await playback.manual_user_turn_started()
            return
        stop_strategy.clear_pause()
        await playback.user_turn_started()

    @user_aggregator.event_handler("on_user_turn_stopped")
    async def on_user_turn_stopped(
        aggregator,
        strategy,
        message: UserTurnStoppedMessage,
    ):
        text = (message.content or "").strip()
        logger.info("User voice turn stopped ({} characters)", len(text))
        if not _allows_automatic_turn_controls(input_mode):
            return
        try:
            turn = playback.user_turn_stopped(text)
        except UserTurnTooLongError:
            logger.warning(
                "User voice turn exceeded the {} character contract limit",
                MAX_USER_TURN_CHARACTERS,
            )
            await worker.rtvi.send_error(
                f"本次回答超过 {MAX_USER_TURN_CHARACTERS} 字符，未提交，请精简后重新回答。"
            )
            return
        if turn is None:
            return
        turn_id, content = turn
        await worker.rtvi.send_server_message(
            {
                "type": "offerloop.user-turn",
                "turnId": turn_id,
                "text": content,
                "timestamp": message.timestamp,
            }
        )

    @assistant_aggregator.event_handler("on_assistant_turn_stopped")
    async def on_assistant_turn_stopped(
        aggregator,
        message: AssistantTurnStoppedMessage,
    ):
        content = message.content or ""
        logger.info("Interviewer voice turn stopped ({} characters)", len(content))
        await playback.assistant_turn_completed()

    try:
        await runner.run()
    finally:
        if not tts_warmup_task.done():
            tts_warmup_task.cancel()
        await asyncio.gather(tts_warmup_task, return_exceptions=True)


async def run_bot(transport: BaseTransport, runner_args: RunnerArguments) -> None:
    await run_voice_pipeline(transport, runner_args)


async def bot(runner_args: RunnerArguments):
    transport_params = {
        "webrtc": lambda: TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
        ),
    }

    transport = await create_transport(runner_args, transport_params)
    await run_bot(transport, runner_args)


from pipecat.runner.run import app


@app.get("/internal/ready")
async def internal_ready():
    configuration_error = voice_provider_configuration_error()
    if configuration_error is not None:
        logger.warning("Voice providers are not configured: {}", configuration_error)
        return JSONResponse(status_code=503, content={"status": "not-configured"})
    return {"status": "ready"}


@app.post("/internal/sessions/{session_id}/close")
async def close_internal_session(session_id: str, request: Request):
    try:
        payload = await request.json()
    except Exception:
        payload = {}
    reason = payload.get("reason") if isinstance(payload, dict) else None
    if reason not in {"session-released", "session-expired"}:
        return {"status": "invalid_reason"}
    await realtime_sessions.release(session_id, reason)
    return {"status": "success"}


if __name__ == "__main__":
    from pipecat.runner.run import main

    main()
