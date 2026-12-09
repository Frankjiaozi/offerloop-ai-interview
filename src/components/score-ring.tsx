import type { CSSProperties } from "react";

export function ScoreRing({
  score,
  label = "综合能力",
}: {
  score: number;
  label?: string;
}) {
  return (
    <div
      className="score-ring"
      style={
        {
          "--score": Math.max(0, Math.min(100, score)),
        } as CSSProperties
      }
      aria-label={`${label} ${score} 分`}
    >
      <strong>{Math.round(score)}</strong>
      <small>{label}</small>
    </div>
  );
}
