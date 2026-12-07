import { METER_TIERS, tierForShare } from "./game/engine";
import { compareScores, POINTS, type Result, type Score } from "./game/result";

/** Pure maths for the /statistika page; loading lives in player-stats-service.ts. */

export interface StatsMatch {
  readonly id: string;
  readonly day: string;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
}

export interface StatsMove {
  readonly matchId: string;
  readonly slot: number;
  readonly prompt: string;
  /** Accepted answer's label; null for wrong answers and timeouts. */
  readonly label: string | null;
  readonly rawAnswer: string | null;
  readonly share: number | null;
  readonly meters: number;
  /** answered_at - served_at; null if unknown. */
  readonly responseMs: number | null;
}

export interface HistoryEntry extends Score {
  readonly day: string;
  readonly benchmark: Score | null;
  readonly result: Result;
}

export interface RareHit {
  readonly day: string;
  readonly prompt: string;
  readonly label: string;
  readonly share: number;
  readonly meters: number;
}

export interface PartStats {
  readonly part: "first" | "second" | "stoppage";
  readonly answered: number;
  readonly correct: number;
}

export interface PlayerStats {
  readonly totals: {
    readonly played: number;
    readonly won: number;
    readonly drawn: number;
    readonly lost: number;
    readonly points: number;
    readonly goalsFor: number;
    readonly goalsAgainst: number;
  };
  readonly answers: {
    readonly total: number;
    readonly correct: number;
    readonly wrong: number;
    readonly timeouts: number;
    /** Average metres of a correct attacking answer (counter stops gain no metres). */
    readonly avgMeters: number | null;
    /** Correct answers given while defending a counter: they stop it but gain no metres. */
    readonly counterStops: number;
    /** Average metres gained per match. */
    readonly metersPerMatch: number | null;
    /** Average time to a correct answer. */
    readonly avgResponseMs: number | null;
    /** Share of correct answers within the fastest speed bonus. */
    readonly fastShare: number | null;
  };
  /** Correct answers per rarity tier, most common first. */
  readonly tiers: readonly { readonly label: string; readonly meters: number; readonly count: number }[];
  readonly rarest: readonly RareHit[];
  readonly parts: readonly PartStats[];
  readonly bestWin: HistoryEntry | null;
  /** Newest first. */
  readonly history: readonly HistoryEntry[];
}

const RAREST_COUNT = 5;
const FAST_MS = 5_000;

const average = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

function partOf(slot: number): PartStats["part"] {
  if (slot <= 4) return "first";
  if (slot <= 8) return "second";
  return "stoppage";
}

export function buildPlayerStats(
  matches: readonly StatsMatch[],
  moves: readonly StatsMove[],
  benchmarks: ReadonlyMap<string, Score>,
): PlayerStats {
  const history: HistoryEntry[] = [...matches]
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((m) => {
      const benchmark = benchmarks.get(m.day) ?? null;
      return {
        day: m.day,
        goalsFor: m.goalsFor,
        goalsAgainst: m.goalsAgainst,
        benchmark,
        result: compareScores(m, benchmark ?? { goalsFor: 0, goalsAgainst: 0 }),
      };
    });

  const count = (r: Result) => history.filter((h) => h.result === r).length;
  const totals = {
    played: history.length,
    won: count("W"),
    drawn: count("D"),
    lost: count("L"),
    points: history.reduce((sum, h) => sum + POINTS[h.result], 0),
    goalsFor: history.reduce((sum, h) => sum + h.goalsFor, 0),
    goalsAgainst: history.reduce((sum, h) => sum + h.goalsAgainst, 0),
  };

  const correct = moves.filter((m) => m.label !== null && m.share !== null);
  const timeouts = moves.filter((m) => m.label === null && m.rawAnswer === null).length;
  const correctTimes = correct.map((m) => m.responseMs).filter((ms): ms is number => ms !== null);
  const totalMeters = correct.reduce((sum, m) => sum + m.meters, 0);

  const tierCounts = new Map<string, number>();
  for (const m of correct) {
    const tier = tierForShare(m.share as number);
    tierCounts.set(tier.label, (tierCounts.get(tier.label) ?? 0) + 1);
  }

  const dayOf = new Map(matches.map((m) => [m.id, m.day]));
  const rarest: RareHit[] = [...correct]
    .sort((a, b) => (a.share as number) - (b.share as number) || b.meters - a.meters)
    .slice(0, RAREST_COUNT)
    .map((m) => ({
      day: dayOf.get(m.matchId) ?? "",
      prompt: m.prompt,
      label: m.label as string,
      share: m.share as number,
      meters: m.meters,
    }));

  const parts: PartStats[] = (["first", "second", "stoppage"] as const).map((part) => {
    const inPart = moves.filter((m) => partOf(m.slot) === part);
    return { part, answered: inPart.length, correct: inPart.filter((m) => m.label !== null).length };
  });

  const wins = history.filter((h) => h.result === "W");
  const margin = (h: HistoryEntry) =>
    h.goalsFor - h.goalsAgainst - ((h.benchmark?.goalsFor ?? 0) - (h.benchmark?.goalsAgainst ?? 0));
  const bestWin = wins.reduce<HistoryEntry | null>(
    (best, h) => (best === null || margin(h) > margin(best) || (margin(h) === margin(best) && h.goalsFor > best.goalsFor) ? h : best),
    null,
  );

  return {
    totals,
    answers: {
      total: moves.length,
      correct: correct.length,
      wrong: moves.length - correct.length - timeouts,
      timeouts,
      avgMeters: average(correct.filter((m) => m.meters > 0).map((m) => m.meters)),
      counterStops: correct.filter((m) => m.meters === 0).length,
      metersPerMatch: history.length === 0 ? null : totalMeters / history.length,
      avgResponseMs: average(correctTimes),
      fastShare: correctTimes.length === 0 ? null : correctTimes.filter((ms) => ms <= FAST_MS).length / correctTimes.length,
    },
    tiers: METER_TIERS.map((t) => ({ label: t.label, meters: t.meters, count: tierCounts.get(t.label) ?? 0 })),
    rarest,
    parts,
    bestWin,
    history,
  };
}
