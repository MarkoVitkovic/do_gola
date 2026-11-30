import { GOAL_DISTANCE, type Phase } from "@/lib/game/engine";

interface Props {
  readonly ball: number;
  readonly phase: Phase;
}

/** Attacking half only: the left edge is the halfway line, the right edge is the goal. */
export function Pitch({ ball, phase }: Props) {
  const defending = phase === "defend";
  const progress = defending ? 4 : Math.min(ball / GOAL_DISTANCE, 1) * 92 + 4;
  const label = defending ? "Kontra! Pogodi da obraniš." : `${GOAL_DISTANCE - ball} m do gola`;

  return (
    <div className={`pitch${defending ? " pitch--defend" : ""}`} role="img" aria-label={label}>
      <div className="pitch__center" />
      <div className="pitch__box" />
      <div className="pitch__goal" />
      <div className="pitch__ball" style={{ left: `${progress}%` }} />
      <span className="pitch__label">{label}</span>
    </div>
  );
}
