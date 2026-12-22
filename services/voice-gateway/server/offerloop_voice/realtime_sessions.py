from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, Protocol
from uuid import uuid4

from loguru import logger

PlaybackEventSender = Callable[[dict[str, Any]], Awaitable[None]]
PlaybackStopper = Callable[[], Awaitable[None]]
PlaybackStarter = Callable[[str], Awaitable[None]]
MAX_USER_TURN_CHARACTERS = 5000


class UserTurnTooLongError(ValueError):
    def __init__(self, length: int) -> None:
        super().__init__(f"User turn is {length} characters; maximum is {MAX_USER_TURN_CHARACTERS}.")
        self.length = length


@dataclass(frozen=True)
class SpeakRequest:
    utterance_id: str
    text: str
    reply_to_turn_id: str | None = None


@dataclass
class PlaybackRecord:
    request: SpeakRequest
    state: str = "queued"
    reason: str | None = None


def _iso_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def _is_uuid(value: object) -> bool:
    if not isinstance(value, str) or len(value) != 36:
        return False
    parts = value.split("-")
    return (
        [len(part) for part in parts] == [8, 4, 4, 4, 12]
        and all(character in "0123456789abcdefABCDEF" for part in parts for character in part)
    )


def parse_speak_message(data: object) -> SpeakRequest | None:
    if not isinstance(data, dict):
        return None
    utterance_id = data.get("utteranceId")
    text = data.get("text")
    reply_to_turn_id = data.get("replyToTurnId")
    if (
        not isinstance(utterance_id, str)
        or not 1 <= len(utterance_id.strip()) <= 128
        or not isinstance(text, str)
        or not 1 <= len(text.strip()) <= 5000
        or (reply_to_turn_id is not None and not _is_uuid(reply_to_turn_id))
    ):
        return None
    return SpeakRequest(
        utterance_id=utterance_id.strip(),
        reply_to_turn_id=reply_to_turn_id,
        text=text.strip(),
    )


class PlaybackController:
    """Own the observable playback state for one Next.js voice session."""

    def __init__(self) -> None:
        self._send: PlaybackEventSender | None = None
        self._stop: PlaybackStopper | None = None
        self._start: PlaybackStarter | None = None
        self._connected = False
        self._current: str | None = None
        self._queue: deque[str] = deque()
        self._records: dict[str, PlaybackRecord] = {}
        self._deferred: list[dict[str, Any]] = []
        self._latest_turn_id: str | None = None
        self._pending_turn_id: str | None = None
        # Manual turn IDs come from the page. Retired IDs stay here so a
        # reconnect or delayed speak cannot revive an already replaced turn.
        self._stale_manual_turn_ids: set[str] = set()
        self._paused_request: SpeakRequest | None = None
        self._lock = asyncio.Lock()

    def _event(self, record: PlaybackRecord, state: str, reason: str | None = None) -> dict[str, Any]:
        record.state = state
        record.reason = reason
        event: dict[str, Any] = {
            "type": "offerloop.playback",
            "utteranceId": record.request.utterance_id,
            "state": state,
            "timestamp": _iso_now(),
        }
        if record.request.reply_to_turn_id is not None:
            event["replyToTurnId"] = record.request.reply_to_turn_id
        if reason is not None:
            event["reason"] = reason
        return event

    async def _emit(self, event: dict[str, Any]) -> None:
        if self._connected and self._send is not None:
            try:
                await self._send(event)
            except Exception:
                logger.warning("Deferred a playback event because delivery failed")
                self._deferred.append(event)
        else:
            self._deferred.append(event)

    async def _stop_output(self) -> None:
        if self._stop is not None:
            await self._stop()

    async def attach(
        self,
        *,
        send: PlaybackEventSender,
        stop: PlaybackStopper,
        start: PlaybackStarter,
    ) -> None:
        async with self._lock:
            self._send = send
            self._stop = stop
            self._start = start
            self._connected = True
            deferred, self._deferred = self._deferred, []
            for index, event in enumerate(deferred):
                try:
                    await send(event)
                except Exception:
                    self._deferred.extend(deferred[index:])
                    break

    async def detach(self) -> None:
        async with self._lock:
            if not self._connected:
                return
            self._connected = False
            if self._current is not None:
                record = self._records[self._current]
                if record.state == "started":
                    await self._stop_output()
                    await self._emit(self._event(record, "interrupted", "connection-lost"))
                elif record.state == "starting":
                    await self._stop_output()
                    await self._emit(self._event(record, "discarded", "stale-turn"))
                self._current = None
            while self._queue:
                utterance_id = self._queue.popleft()
                record = self._records[utterance_id]
                if record.state == "queued":
                    await self._emit(self._event(record, "discarded", "stale-turn"))

    async def accept_speak(
        self,
        request: SpeakRequest,
        *,
        input_mode: Literal["auto", "manual"] = "auto",
    ) -> bool:
        async with self._lock:
            existing = self._records.get(request.utterance_id)
            retry_after_reconnect = (
                existing is not None
                and existing.state == "interrupted"
                and existing.reason == "connection-lost"
                and self._connected
            )
            if existing is not None and not retry_after_reconnect:
                return False

            record = PlaybackRecord(request=request)
            self._records[request.utterance_id] = record
            if request.reply_to_turn_id is not None:
                if input_mode == "manual":
                    if request.reply_to_turn_id in self._stale_manual_turn_ids:
                        await self._emit(
                            self._event(record, "discarded", "stale-turn")
                        )
                        return False
                    if request.reply_to_turn_id != self._latest_turn_id:
                        if self._latest_turn_id is not None:
                            self._stale_manual_turn_ids.add(self._latest_turn_id)
                        self._latest_turn_id = request.reply_to_turn_id
                elif (
                    self._latest_turn_id is not None
                    and request.reply_to_turn_id != self._latest_turn_id
                ):
                    await self._emit(self._event(record, "discarded", "stale-turn"))
                    return False

            if not self._connected:
                return False

            if self._current is not None:
                current = self._records[self._current]
                if current.state == "started":
                    await self._stop_output()
                    await self._emit(self._event(current, "interrupted", "new-turn"))
                elif current.state == "starting":
                    await self._stop_output()
                    await self._emit(self._event(current, "discarded", "stale-turn"))
                self._current = None
            while self._queue:
                queued = self._records[self._queue.popleft()]
                if queued.state == "queued":
                    await self._emit(self._event(queued, "discarded", "stale-turn"))

            self._queue.append(request.utterance_id)
            await self._start_next()
            return True

    async def _start_next(self) -> None:
        if self._current is not None or not self._queue or not self._connected:
            return
        utterance_id = self._queue.popleft()
        record = self._records[utterance_id]
        if record.state != "queued":
            return
        self._current = utterance_id
        record.state = "starting"
        if self._start is not None:
            await self._start(record.request.text)

    async def mark_audio_started(self) -> None:
        async with self._lock:
            if self._current is None:
                return
            record = self._records[self._current]
            if record.state == "starting":
                await self._emit(self._event(record, "started"))

    async def user_turn_started(self) -> None:
        async with self._lock:
            self._pending_turn_id = str(uuid4())
            self._latest_turn_id = self._pending_turn_id
            await self._stop_for_user_speech()

    async def manual_user_turn_started(self) -> None:
        async with self._lock:
            if self._latest_turn_id is not None:
                self._stale_manual_turn_ids.add(self._latest_turn_id)
                self._latest_turn_id = None
            await self._stop_for_user_speech()

    async def _stop_for_user_speech(self) -> None:
        if self._current is not None:
            current = self._records[self._current]
            if current.state == "started":
                await self._stop_output()
                await self._emit(self._event(current, "interrupted", "user-speech"))
            elif current.state == "starting":
                await self._stop_output()
                await self._emit(self._event(current, "discarded", "stale-turn"))
            self._current = None
        while self._queue:
            queued = self._records[self._queue.popleft()]
            if queued.state == "queued":
                await self._emit(self._event(queued, "discarded", "stale-turn"))

    async def pause_interview(self) -> None:
        async with self._lock:
            if self._current is not None:
                current = self._records[self._current]
                self._paused_request = current.request
                if current.state == "started":
                    await self._stop_output()
                    await self._emit(
                        self._event(current, "interrupted", "session-paused")
                    )
                elif current.state == "starting":
                    await self._stop_output()
                    await self._emit(
                        self._event(current, "discarded", "session-paused")
                    )
                self._current = None
            while self._queue:
                queued = self._records[self._queue.popleft()]
                if queued.state == "queued":
                    await self._emit(
                        self._event(queued, "discarded", "session-paused")
                    )

    async def resume_interview(self) -> None:
        async with self._lock:
            request = self._paused_request
            self._paused_request = None
            if request is None or not self._connected or self._current is not None:
                return
            record = self._records[request.utterance_id]
            record.state = "starting"
            record.reason = None
            self._current = request.utterance_id
            if self._start is not None:
                await self._start(request.text)

    def user_turn_stopped(self, text: str) -> tuple[str, str] | None:
        content = text.strip()
        if len(content) > MAX_USER_TURN_CHARACTERS:
            raise UserTurnTooLongError(len(content))
        if len(content) < 2:
            return None
        turn_id = self._pending_turn_id or str(uuid4())
        self._pending_turn_id = None
        self._latest_turn_id = turn_id
        return turn_id, content

    async def assistant_turn_completed(self) -> None:
        async with self._lock:
            if self._current is None:
                return
            record = self._records[self._current]
            if record.state != "started":
                if record.state == "starting":
                    await self._stop_output()
                    await self._emit(self._event(record, "discarded", "stale-turn"))
                    self._current = None
                    await self._start_next()
                return
            await self._emit(self._event(record, "completed"))
            self._current = None
            await self._start_next()

    async def release(self, reason: str) -> None:
        async with self._lock:
            if self._current is not None:
                current = self._records[self._current]
                if current.state == "started":
                    await self._stop_output()
                    await self._emit(self._event(current, "interrupted", reason))
                elif current.state == "starting":
                    await self._stop_output()
                    await self._emit(self._event(current, "discarded", reason))
                self._current = None
            while self._queue:
                queued = self._records[self._queue.popleft()]
                if queued.state == "queued":
                    await self._emit(self._event(queued, "discarded", reason))


class SessionController(Protocol):
    async def send_message(self, payload: dict[str, Any]) -> None: ...

    async def stop_playback(self) -> None: ...

    async def start_playback(self, text: str) -> None: ...

    async def cancel_worker(self) -> None: ...


@dataclass
class RuntimeSession:
    playback: PlaybackController
    controller: SessionController | None = None
    grace_task: asyncio.Task[None] | None = None


class RealtimeSessionRegistry:
    def __init__(self, *, grace_seconds: float = 30.0) -> None:
        self._sessions: dict[str, RuntimeSession] = {}
        self._grace_seconds = grace_seconds

    def set_grace_seconds(self, value: float) -> None:
        self._grace_seconds = value

    def _runtime(self, session_id: str) -> RuntimeSession:
        return self._sessions.setdefault(session_id, RuntimeSession(PlaybackController()))

    async def attach(self, session_id: str, controller: SessionController) -> None:
        runtime = self._runtime(session_id)
        previous = runtime.controller
        if runtime.grace_task is not None:
            runtime.grace_task.cancel()
            runtime.grace_task = None
        if previous is not None and previous is not controller:
            await runtime.playback.detach()
        runtime.controller = controller
        await runtime.playback.attach(
            send=controller.send_message,
            stop=controller.stop_playback,
            start=controller.start_playback,
        )
        if previous is not None and previous is not controller:
            await previous.cancel_worker()

    async def disconnected(self, session_id: str, controller: SessionController) -> None:
        runtime = self._sessions.get(session_id)
        if runtime is None or runtime.controller is not controller:
            return
        await runtime.playback.detach()

        async def expire_after_grace() -> None:
            try:
                await asyncio.sleep(self._grace_seconds)
                current = self._sessions.get(session_id)
                if (
                    current is not None
                    and current is runtime
                    and current.controller is controller
                ):
                    await self.release(session_id, "session-expired")
            except asyncio.CancelledError:
                return

        runtime.grace_task = asyncio.create_task(expire_after_grace())

    async def release(self, session_id: str, reason: str) -> None:
        runtime = self._sessions.get(session_id)
        if runtime is None:
            return
        if runtime.grace_task is not None:
            runtime.grace_task.cancel()
            runtime.grace_task = None
        controller = runtime.controller
        self._sessions.pop(session_id, None)
        try:
            await runtime.playback.release(reason)
        finally:
            if controller is not None:
                await controller.cancel_worker()

    async def handle_speak(
        self,
        session_id: str,
        data: object,
        *,
        input_mode: Literal["auto", "manual"] = "auto",
    ) -> None:
        request = parse_speak_message(data)
        if request is None:
            logger.warning("Ignored offerloop.speak that violates the frozen contract")
            return
        await self._runtime(session_id).playback.accept_speak(
            request,
            input_mode=input_mode,
        )

    def playback(self, session_id: str) -> PlaybackController:
        return self._runtime(session_id).playback


realtime_sessions = RealtimeSessionRegistry()
