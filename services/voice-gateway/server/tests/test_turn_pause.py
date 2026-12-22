import unittest

from offerloop_voice.turn_pause import PausableSpeechTimeoutUserTurnStopStrategy


class PausableTurnStopStrategyTests(unittest.IsolatedAsyncioTestCase):
    def make_ready_strategy(self) -> PausableSpeechTimeoutUserTurnStopStrategy:
        strategy = PausableSpeechTimeoutUserTurnStopStrategy(
            user_speech_timeout=3.0,
        )
        strategy._vad_user_speaking = False
        strategy._text = "这是一段回答。"
        strategy._user_speech_wait_done = True
        strategy._stt_wait_done = True
        return strategy

    async def test_paused_strategy_does_not_report_a_finished_turn(self) -> None:
        strategy = self.make_ready_strategy()
        reports: list[tuple[tuple[object, ...], dict[str, object]]] = []

        async def record_report(*args, **kwargs) -> None:
            reports.append((args, kwargs))

        strategy.report_user_turn_stopped = record_report
        strategy.pause()

        await strategy._maybe_report_user_turn_stopped()
        self.assertEqual(reports, [])

        strategy.clear_pause()
        await strategy._maybe_report_user_turn_stopped()
        self.assertEqual(len(reports), 1)

    async def test_resume_starts_a_fresh_timer_when_the_old_one_finished(self) -> None:
        strategy = self.make_ready_strategy()
        restart_count = 0

        async def record_restart() -> None:
            nonlocal restart_count
            restart_count += 1

        strategy._restart_user_speech_timer = record_restart
        strategy.pause()

        await strategy.resume()

        self.assertFalse(strategy._offerloop_turn_paused)
        self.assertEqual(restart_count, 1)

    async def test_resume_without_an_answer_countdown_does_not_start_one(self) -> None:
        strategy = self.make_ready_strategy()
        strategy._user_speech_wait_done = False
        restart_count = 0

        async def record_restart() -> None:
            nonlocal restart_count
            restart_count += 1

        strategy._restart_user_speech_timer = record_restart
        strategy.pause()
        await strategy.resume()

        self.assertEqual(restart_count, 0)

    async def test_interview_resume_keeps_an_explicit_turn_pause(self) -> None:
        strategy = self.make_ready_strategy()
        restart_count = 0

        async def record_restart() -> None:
            nonlocal restart_count
            restart_count += 1

        strategy._restart_user_speech_timer = record_restart
        strategy.pause()
        strategy.pause_interview()
        await strategy.resume_interview()
        await strategy._maybe_report_user_turn_stopped()
        self.assertEqual(restart_count, 0)

        await strategy.resume()
        self.assertEqual(restart_count, 1)


if __name__ == "__main__":
    unittest.main()
