import { addDays } from "../day";
import { type MoveOutcome, tierForShare } from "../game/engine";
import type { Result } from "../game/result";
import { type AbsenceRule, type CompletedFixture, scoreFixture, type StandingRow } from "./standings";

export const FORM_LENGTH = 5;
const SAME_MIND_LIMIT = 3;

/* Table extras ------------------------------------------------------------- */

/** Positive = moved up since the previous table. Players new to the table count as 0. */
export function positionChanges(
  current: readonly StandingRow[],
  previous: readonly StandingRow[],
): ReadonlyMap<string, number> {
  const before = new Map(previous.map((row, index) => [row.playerId, index]));
  return new Map(current.map((row, index) => [row.playerId, (before.get(row.playerId) ?? index) - index]));
}

export interface DatedFixture extends CompletedFixture {
  readonly day: string;
}

/** Last results per player, oldest first. */
export function recentForm(
  fixtures: readonly DatedFixture[],
  rule: AbsenceRule,
  limit = FORM_LENGTH,
): ReadonlyMap<string, readonly Result[]> {
  const form = new Map<string, Result[]>();
  const push = (playerId: string, result: Result) => {
    const list = form.get(playerId) ?? [];
    list.push(result);
    form.set(playerId, list);
  };

  const ordered = [...fixtures].sort((a, b) => a.day.localeCompare(b.day));
  for (const fixture of ordered) {
    const outcome = scoreFixture(fixture, rule);
    push(fixture.homeId, outcome.home.result);
    if (fixture.awayId && outcome.away) push(fixture.awayId, outcome.away.result);
  }
  return new Map([...form].map(([id, results]) => [id, results.slice(-limit)]));
}

/** Consecutive played days ending today, or yesterday if today isn't played yet. */
export function streakFromDays(days: ReadonlySet<string>, today: string): number {
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/* Today's team answers and awards ----------------------------------------- */

export interface TeamMove {
  readonly playerId: string;
  readonly name: string;
  readonly slot: number;
  readonly prompt: string;
  readonly outcome: MoveOutcome;
  readonly meters: number;
  /** Set for correct answers only. */
  readonly share: number | null;
  readonly answerId: string | null;
  readonly answerLabel: string | null;
  readonly rawAnswer: string | null;
  /** Time from showing the category to the answer; null for timeouts. */
  readonly responseMs: number | null;
}

export interface TeamAnswer {
  readonly playerId: string;
  readonly name: string;
  readonly label: string | null;
  readonly rawAnswer: string | null;
  readonly outcome: MoveOutcome;
  readonly meters: number;
}

export interface TeamCategory {
  readonly slot: number;
  readonly prompt: string;
  /** Correct answers first, then by metres gained. */
  readonly answers: readonly TeamAnswer[];
}

function isCorrect(move: TeamMove): boolean {
  return move.answerId !== null;
}

function isWrong(move: TeamMove): boolean {
  return move.outcome === "miss" || move.outcome === "conceded";
}

export function teamCategories(moves: readonly TeamMove[]): TeamCategory[] {
  const bySlot = new Map<number, TeamMove[]>();
  for (const move of moves) bySlot.set(move.slot, [...(bySlot.get(move.slot) ?? []), move]);

  return [...bySlot.entries()]
    .sort(([a], [b]) => a - b)
    .map(([slot, list]) => ({
      slot,
      prompt: list[0]?.prompt ?? "",
      answers: [...list]
        .sort(
          (a, b) =>
            Number(isCorrect(b)) - Number(isCorrect(a)) ||
            (a.share ?? 1) - (b.share ?? 1) ||
            b.meters - a.meters ||
            a.name.localeCompare(b.name, "hr"),
        )
        .map((m) => ({
          playerId: m.playerId,
          name: m.name,
          label: m.answerLabel,
          rawAnswer: m.rawAnswer,
          outcome: m.outcome,
          meters: m.meters,
        })),
    }));
}

export interface Masterstroke {
  readonly name: string;
  readonly label: string;
  readonly prompt: string;
  /** What the answer was worth when it was given. */
  readonly meters: number;
  readonly share: number;
}

export interface SameMind {
  readonly names: readonly string[];
  readonly label: string;
  readonly prompt: string;
}

export interface Fastest {
  readonly name: string;
  readonly label: string;
  readonly prompt: string;
  readonly seconds: number;
}

export interface WoodenLeg {
  readonly names: readonly string[];
  readonly misses: number;
}

export interface Awards {
  readonly masterstroke: Masterstroke | null;
  readonly sameMind: readonly SameMind[];
  readonly fastest: Fastest | null;
  readonly woodenLeg: WoodenLeg | null;
}

export function computeAwards(moves: readonly TeamMove[]): Awards {
  const correct = moves.filter(
    (m): m is TeamMove & { share: number; answerId: string; answerLabel: string } =>
      isCorrect(m) && m.share !== null && m.answerLabel !== null,
  );

  const rarest = [...correct].sort((a, b) => a.share - b.share || a.name.localeCompare(b.name, "hr"))[0];
  const masterstroke = rarest
    ? {
        name: rarest.name,
        label: rarest.answerLabel,
        prompt: rarest.prompt,
        meters: tierForShare(rarest.share).meters,
        share: rarest.share,
      }
    : null;

  const groups = new Map<string, typeof correct>();
  for (const move of correct) {
    const key = `${move.slot}|${move.answerId}`;
    groups.set(key, [...(groups.get(key) ?? []), move]);
  }
  const sameMind = [...groups.values()]
    .filter((group) => new Set(group.map((m) => m.playerId)).size >= 2)
    .sort((a, b) => (a[0]?.share ?? 1) - (b[0]?.share ?? 1) || b.length - a.length)
    .slice(0, SAME_MIND_LIMIT)
    .map((group) => ({
      names: [...new Set(group.map((m) => m.name))].sort((a, b) => a.localeCompare(b, "hr")),
      label: group[0]?.answerLabel ?? "",
      prompt: group[0]?.prompt ?? "",
    }));

  const quickest = correct
    .filter((m) => m.responseMs !== null)
    .sort((a, b) => (a.responseMs ?? 0) - (b.responseMs ?? 0))[0];
  const fastest =
    quickest && quickest.responseMs !== null
      ? {
          name: quickest.name,
          label: quickest.answerLabel,
          prompt: quickest.prompt,
          seconds: Math.round(quickest.responseMs / 100) / 10,
        }
      : null;

  const misses = new Map<string, { name: string; count: number }>();
  for (const move of moves.filter(isWrong)) {
    const entry = misses.get(move.playerId) ?? { name: move.name, count: 0 };
    entry.count += 1;
    misses.set(move.playerId, entry);
  }
  const most = Math.max(0, ...[...misses.values()].map((e) => e.count));
  const woodenLeg =
    most > 0
      ? {
          misses: most,
          names: [...misses.values()]
            .filter((e) => e.count === most)
            .map((e) => e.name)
            .sort((a, b) => a.localeCompare(b, "hr")),
        }
      : null;

  return { masterstroke, sameMind, fastest, woodenLeg };
}
