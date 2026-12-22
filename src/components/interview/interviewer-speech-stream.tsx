"use client";

import type { CSSProperties } from "react";

interface InterviewerSpeechStreamProps {
  text: string;
  streaming: boolean;
}

const TOKEN_PATTERN = /[A-Za-z0-9_./+#-]+|\s+|./gu;
const MIN_REVEAL_DELAY_MS = 55;
const MAX_REVEAL_DELAY_MS = 180;
const TARGET_REVEAL_DURATION_MS = 10_000;

function splitStreamTokens(text: string) {
  return text.match(TOKEN_PATTERN) ?? [];
}

export function InterviewerSpeechStream({
  text,
  streaming,
}: InterviewerSpeechStreamProps) {
  const tokens = splitStreamTokens(text);
  const revealDelay = Math.min(
    MAX_REVEAL_DELAY_MS,
    Math.max(
      MIN_REVEAL_DELAY_MS,
      Math.round(TARGET_REVEAL_DURATION_MS / Math.max(tokens.length, 1)),
    ),
  );

  return (
    <>
      <span className="sr-only">{text}</span>
      <span
        className={`interviewer-speech-stream ${
          streaming ? "is-streaming" : ""
        }`}
        aria-hidden="true"
      >
        {tokens.map((token, index) => (
          <span
            key={`${index}-${token}`}
            className="interviewer-speech-token"
            style={
              {
                "--speech-token-delay": `${index * revealDelay}ms`,
              } as CSSProperties
            }
          >
            {token}
          </span>
        ))}
        {streaming && <span className="interviewer-speech-caret" />}
      </span>
    </>
  );
}
