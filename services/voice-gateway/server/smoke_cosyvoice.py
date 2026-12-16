from __future__ import annotations

import argparse
import json
import os
import time
import wave
from pathlib import Path

from dashscope import Client as DashScopeClient
from dotenv import load_dotenv

from offerloop_voice.cosyvoice_config import CosyVoiceConfig

SERVER_DIR = Path(__file__).resolve().parent
REPO_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(SERVER_DIR / ".env", override=False)
load_dotenv(REPO_ROOT / ".env.local", override=False)

DEFAULT_TEXT = (
    "你好，我是今天的面试官。我们先花几分钟聊一聊你的项目经历，你可以重点介绍自己负责的部分。"
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Synthesize one CosyVoice smoke-test WAV.")
    parser.add_argument("--text", default=DEFAULT_TEXT)
    parser.add_argument(
        "--output",
        type=Path,
        default=SERVER_DIR / "artifacts" / "cosyvoice-longanhuan-v3-smoke.wav",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    config = CosyVoiceConfig.from_env()
    model = os.getenv("COSYVOICE_MODEL", "cosyvoice-v3-flash")
    voice = os.getenv("COSYVOICE_VOICE", "longanhuan_v3")
    sample_rate = int(os.getenv("COSYVOICE_SAMPLE_RATE", "24000"))
    volume = int(os.getenv("COSYVOICE_VOLUME", "50"))
    speech_rate = float(os.getenv("COSYVOICE_SPEECH_RATE", "1.0"))
    pitch_rate = float(os.getenv("COSYVOICE_PITCH_RATE", "1.0"))
    timeout_seconds = float(os.getenv("COSYVOICE_TIMEOUT_SECONDS", "15.0"))

    client = DashScopeClient(
        api_key=config.api_key,
        region=config.region,
        workspace=config.workspace,
        timeout=timeout_seconds,
        max_retries=0,
    )
    session = client.audio.tts.connect(
        model=model,
        voice=voice,
        format="pcm",
        sample_rate=sample_rate,
        volume=volume,
        rate=speech_rate,
        pitch=pitch_rate,
    )
    chunks: list[bytes] = []
    first_audio_ms: float | None = None
    started_at = time.perf_counter()
    try:
        session.start()
        request_at = time.perf_counter()
        session.send_text(args.text)
        session.stop()
        for item in session.events():
            if not isinstance(item, (bytes, bytearray)) or not item:
                continue
            if first_audio_ms is None:
                first_audio_ms = (time.perf_counter() - request_at) * 1000
            chunks.append(bytes(item))
    except KeyboardInterrupt:
        session.cancel()
    finally:
        session.close()

    audio = b"".join(chunks)
    if not audio:
        raise RuntimeError("CosyVoice returned no PCM audio. Check the API key and model access.")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(args.output), "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(audio)

    result = {
        "model": model,
        "voice": voice,
        "sample_rate": sample_rate,
        "text_characters": len(args.text),
        "audio_chunks": len(chunks),
        "audio_bytes": len(audio),
        "audio_seconds": round(len(audio) / (sample_rate * 2), 3),
        "first_audio_ms": round(first_audio_ms or 0.0, 1),
        "total_seconds": round(time.perf_counter() - started_at, 3),
        "output": str(args.output.resolve()),
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
