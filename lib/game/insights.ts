import { tierForShare } from "./engine";
import { smoothedShare } from "./rarity";

/** Goal differences beyond this are folded into the edge buckets ("≤−4", "≥+4"). */
export const HISTOGRAM_EDGE = 4;

export interface GoalDiffBucket {
  readonly goalDiff: number;
  readonly label: string;
  readonly players: number;
}

export interface StandingAmongPlayers {
  /** Finished players of the day, including the viewer. */
  readonly players: number;
  readonly behind: number;
  readonly level: number;
  readonly ahead: number;
  /** Share of the other players with a worse goal difference; null when nobody else has finished. */
  readonly betterThanPercent: number | null;
}

export interface AnswerStat {
  readonly label: string;
  readonly players: number;
  /** Share of all correct answers to the category, 0–100. */
  readonly percent: number;
  /** What this answer is worth right now for the next player. */
  readonly meters: number;
  readonly mine: boolean;
}

export interface CategoryInsight {
  readonly slot: number;
  readonly prompt: string;
  readonly totalCorrect: number;
  /** Most popular first. */
  readonly answers: readonly AnswerStat[];
}

export interface DayInsights {
  readonly myGoalDiff: number;
  readonly standing: StandingAmongPlayers;
  readonly histogram: readonly GoalDiffBucket[];
  readonly categories: readonly CategoryInsight[];
}

export interface GoalDiffCount {
  readonly goalDiff: number;
  readonly players: number;
}

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

export function clampGoalDiff(goalDiff: number): number {
  return Math.min(Math.max(goalDiff, -HISTOGRAM_EDGE), HISTOGRAM_EDGE);
}

export function buildHistogram(counts: readonly GoalDiffCount[]): GoalDiffBucket[] {
  const buckets: GoalDiffBucket[] = [];
  for (let diff = -HISTOGRAM_EDGE; diff <= HISTOGRAM_EDGE; diff += 1) {
    const players = counts.filter((c) => clampGoalDiff(c.goalDiff) === diff).reduce((sum, c) => sum + c.players, 0);
    const label =
      diff === -HISTOGRAM_EDGE ? `≤${signed(diff)}` : diff === HISTOGRAM_EDGE ? `≥${signed(diff)}` : signed(diff);
    buckets.push({ goalDiff: diff, label, players });
  }
  return buckets;
}

/** `counts` includes the viewer's own finished match. */
export function standingAmong(counts: readonly GoalDiffCount[], myGoalDiff: number): StandingAmongPlayers {
  let behind = 0;
  let level = 0;
  let ahead = 0;
  for (const c of counts) {
    if (c.goalDiff < myGoalDiff) behind += c.players;
    else if (c.goalDiff > myGoalDiff) ahead += c.players;
    else level += c.players;
  }
  // The viewer is one of the "level" players; never count them against themselves.
  level = Math.max(level - 1, 0);
  const players = behind + level + ahead + 1;
  const others = players - 1;
  return {
    players,
    behind,
    level,
    ahead,
    betterThanPercent: others > 0 ? Math.round((behind / others) * 100) : null,
  };
}

export interface CandidateAnswer {
  readonly id: string;
  readonly label: string;
  readonly priorShare: number | null;
}

export function buildAnswerStats(
  candidates: readonly CandidateAnswer[],
  playersByAnswer: ReadonlyMap<string, number>,
  myLabel: string | null,
): { readonly totalCorrect: number; readonly answers: AnswerStat[] } {
  const totalCorrect = candidates.reduce((sum, c) => sum + (playersByAnswer.get(c.id) ?? 0), 0);
  const fallbackPrior = candidates.length > 0 ? 1 / candidates.length : 1;

  const answers = candidates.map((c) => {
    const players = playersByAnswer.get(c.id) ?? 0;
    const prior = c.priorShare ?? fallbackPrior;
    const share = smoothedShare({ sameCount: players, totalCount: totalCorrect, priorShare: prior });
    return {
      stat: {
        label: c.label,
        players,
        percent: totalCorrect > 0 ? (players / totalCorrect) * 100 : 0,
        meters: tierForShare(share).meters,
        mine: c.label === myLabel,
      },
      prior,
    };
  });

  answers.sort(
    (a, b) =>
      b.stat.players - a.stat.players || b.prior - a.prior || a.stat.label.localeCompare(b.stat.label, "hr"),
  );
  return { totalCorrect, answers: answers.map((a) => a.stat) };
}
