export interface Score {
  readonly goalsFor: number;
  readonly goalsAgainst: number;
}

export type Result = "W" | "D" | "L";

export const POINTS: Readonly<Record<Result, 0 | 1 | 3>> = { W: 3, D: 1, L: 0 };

export function goalDiff(score: Score): number {
  return score.goalsFor - score.goalsAgainst;
}

/** Duels are decided by goal difference only; equal difference is a draw. */
export function compareScores(mine: Score, theirs: Score): Result {
  const diff = goalDiff(mine) - goalDiff(theirs);
  if (diff > 0) return "W";
  if (diff < 0) return "L";
  return "D";
}

export function formatScore(score: Score): string {
  return `${score.goalsFor}:${score.goalsAgainst}`;
}
