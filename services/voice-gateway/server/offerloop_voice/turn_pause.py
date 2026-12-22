"""Pausable end-of-turn timing for the voice interview."""

from pipecat.turns.user_stop import SpeechTimeoutUserTurnStopStrategy


class PausableSpeechTimeoutUserTurnStopStrategy(SpeechTimeoutUserTurnStopStrategy):
    """Three-second end-of-turn timer that the browser can freeze and resume."""

    def __init__(self, **kwargs) -> None:
        super().__init__(**kwargs)
        self._offerloop_turn_paused = False
        self._offerloop_interview_paused = False
        self._offerloop_resume_timer = False

    def _capture_resume_timer(self) -> None:
        if self._offerloop_turn_paused or self._offerloop_interview_paused:
            return
        self._offerloop_resume_timer = (
            self._user_speech_timeout_task is not None
            or self._user_speech_wait_done
        ) and not self._vad_user_speaking

    def pause(self) -> None:
        self._capture_resume_timer()
        self._offerloop_turn_paused = True

    def pause_interview(self) -> None:
        self._capture_resume_timer()
        self._offerloop_interview_paused = True

    def clear_pause(self) -> None:
        self._offerloop_turn_paused = False
        self._offerloop_interview_paused = False
        self._offerloop_resume_timer = False

    async def resume(self) -> None:
        self._offerloop_turn_paused = False
        if self._offerloop_interview_paused:
            return
        if self._vad_user_speaking or not self._offerloop_resume_timer:
            self._offerloop_resume_timer = False
            return
        # A resume starts a fresh three-second window. This also covers the case
        # where the original timeout task finished while the timer was frozen.
        self._offerloop_resume_timer = False
        await self._restart_user_speech_timer()

    async def resume_interview(self) -> None:
        self._offerloop_interview_paused = False
        if (
            self._offerloop_turn_paused
            or self._vad_user_speaking
            or not self._offerloop_resume_timer
        ):
            if not self._offerloop_turn_paused:
                self._offerloop_resume_timer = False
            return
        self._offerloop_resume_timer = False
        await self._restart_user_speech_timer()

    async def handle_user_turn_started(self):
        self.clear_pause()
        await super().handle_user_turn_started()

    async def handle_user_turn_stopped(self):
        self.clear_pause()
        await super().handle_user_turn_stopped()

    async def _maybe_report_user_turn_stopped(self):
        if self._offerloop_turn_paused or self._offerloop_interview_paused:
            return
        await super()._maybe_report_user_turn_stopped()
