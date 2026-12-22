import unittest
from uuid import uuid4

from offerloop_voice.realtime_sessions import (
    MAX_USER_TURN_CHARACTERS,
    PlaybackController,
    SpeakRequest,
    UserTurnTooLongError,
    parse_speak_message,
)


class PlaybackHarness:
    def __init__(self) -> None:
        self.events: list[dict[str, object]] = []
        self.started: list[str] = []
        self.stops = 0

    async def send(self, payload: dict[str, object]) -> None:
        self.events.append(payload)

    async def stop(self) -> None:
        self.stops += 1

    async def start(self, text: str) -> None:
        self.started.append(text)

    async def attach(self, playback: PlaybackController) -> None:
        await playback.attach(send=self.send, stop=self.stop, start=self.start)


class RealtimePlaybackTests(unittest.IsolatedAsyncioTestCase):
    async def test_pausing_interview_interrupts_current_speech(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        await playback.accept_speak(SpeakRequest("message-1", "正在播报"))
        await playback.mark_audio_started()

        await playback.pause_interview()

        self.assertEqual(harness.stops, 1)
        self.assertEqual(harness.events[-1]["state"], "interrupted")
        self.assertEqual(harness.events[-1]["reason"], "session-paused")

        await playback.resume_interview()
        await playback.mark_audio_started()
        self.assertEqual(harness.started, ["正在播报", "正在播报"])
        self.assertEqual(harness.events[-1]["state"], "started")

    async def test_emits_started_and_completed_once_for_one_utterance(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        request = SpeakRequest("message-1", "请讲一下你的项目。")

        self.assertTrue(await playback.accept_speak(request))
        await playback.mark_audio_started()
        self.assertFalse(await playback.accept_speak(request))
        await playback.assistant_turn_completed()

        self.assertEqual(harness.started, ["请讲一下你的项目。"])
        self.assertEqual(
            [event["state"] for event in harness.events],
            ["started", "completed"],
        )
        self.assertEqual(harness.events[0]["utteranceId"], "message-1")

    async def test_user_speech_stops_before_interrupted_event(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        await playback.accept_speak(SpeakRequest("message-1", "正在播报"))
        await playback.mark_audio_started()

        await playback.user_turn_started()

        self.assertEqual(harness.stops, 1)
        self.assertEqual(harness.events[-1]["state"], "interrupted")
        self.assertEqual(harness.events[-1]["reason"], "user-speech")
        turn = playback.user_turn_stopped("我的回答")
        self.assertIsNotNone(turn)
        assert turn is not None
        self.assertEqual(turn[1], "我的回答")

    async def test_manual_turn_uses_page_turn_id_and_discards_stale_reply(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        first_turn_id = str(uuid4())
        await playback.accept_speak(
            SpeakRequest("reply-1", "第一轮播报", first_turn_id),
            input_mode="manual",
        )
        await playback.mark_audio_started()
        await playback.assistant_turn_completed()

        await playback.manual_user_turn_started()
        stale = await playback.accept_speak(
            SpeakRequest("late-reply", "迟到的旧回复", first_turn_id),
            input_mode="manual",
        )

        self.assertFalse(stale)
        self.assertEqual(harness.events[-1]["state"], "discarded")
        self.assertEqual(harness.events[-1]["reason"], "stale-turn")

        second_turn_id = str(uuid4())
        accepted = await playback.accept_speak(
            SpeakRequest("reply-2", "第二轮播报", second_turn_id),
            input_mode="manual",
        )
        self.assertTrue(accepted)

    async def test_manual_user_speech_interrupts_playback_without_auto_turn_id(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        await playback.accept_speak(
            SpeakRequest("opening", "请介绍一下项目", None),
            input_mode="manual",
        )
        await playback.mark_audio_started()

        await playback.manual_user_turn_started()

        self.assertEqual(harness.stops, 1)
        self.assertEqual(harness.events[-1]["state"], "interrupted")
        self.assertEqual(harness.events[-1]["reason"], "user-speech")

    async def test_rejects_stale_reply_turn(self) -> None:
        playback = PlaybackController()
        harness = PlaybackHarness()
        await harness.attach(playback)
        await playback.user_turn_started()
        old_turn = playback.user_turn_stopped("上一轮回答")
        self.assertIsNotNone(old_turn)
        assert old_turn is not None
        await playback.user_turn_started()
        playback.user_turn_stopped("更新的回答")

        accepted = await playback.accept_speak(
            SpeakRequest("old-message", "旧回答", old_turn[0])
        )
        self.assertFalse(accepted)

    async def test_connection_lost_event_is_replayed_before_retry(self) -> None:
        playback = PlaybackController()
        first = PlaybackHarness()
        await first.attach(playback)
        request = SpeakRequest("message-1", "正在播报")
        await playback.accept_speak(request)
        await playback.mark_audio_started()

        await playback.detach()

        self.assertEqual(first.events[-1]["state"], "started")
        second = PlaybackHarness()
        await second.attach(playback)
        self.assertEqual(second.events[-1]["state"], "interrupted")
        self.assertEqual(second.events[-1]["reason"], "connection-lost")
        self.assertTrue(await playback.accept_speak(request))
        self.assertEqual(second.started, ["正在播报"])

    async def test_parse_speak_enforces_frozen_contract(self) -> None:
        self.assertIsNone(parse_speak_message({"utteranceId": "", "text": "播报"}))
        self.assertIsNone(
            parse_speak_message(
                {"utteranceId": "message-1", "text": "播报", "replyToTurnId": "voice-1"}
            )
        )
        parsed = parse_speak_message(
            {
                "utteranceId": "message-1",
                "replyToTurnId": str(uuid4()),
                "text": " 播报 ",
            }
        )
        self.assertIsNotNone(parsed)
        assert parsed is not None
        self.assertEqual(parsed.text, "播报")

    async def test_user_turn_enforces_both_contract_length_bounds(self) -> None:
        playback = PlaybackController()
        await playback.user_turn_started()
        playback.user_turn_stopped("a")
        await playback.user_turn_started()
        accepted = playback.user_turn_stopped("a" * MAX_USER_TURN_CHARACTERS)
        self.assertIsNotNone(accepted)
        assert accepted is not None
        self.assertEqual(len(accepted[1]), MAX_USER_TURN_CHARACTERS)

        await playback.user_turn_started()
        with self.assertRaises(UserTurnTooLongError):
            playback.user_turn_stopped("a" * (MAX_USER_TURN_CHARACTERS + 1))


if __name__ == "__main__":
    unittest.main()
