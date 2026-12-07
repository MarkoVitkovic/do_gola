import "server-only";
import { RESERVE_LAST_DAY } from "./reserve";
import { gameDay } from "./day";
import { ensure, ensureMaybe, fetchAll } from "./errors";
import { loadDayAnswers } from "./game/day-answers";
import type { CategoryInsight } from "./game/insights";
import type { Score } from "./game/result";
import { supabaseAdmin } from "./supabase/admin";

export interface ArchiveDay {
  readonly day: string;
  /** The viewer's finished score that day; null if they didn't finish it. */
  readonly mine: Score | null;
}

export interface ArchiveDayView {
  readonly day: string;
  readonly mine: Score | null;
  readonly previousDay: string | null;
  readonly nextDay: string | null;
  readonly categories: readonly CategoryInsight[];
}

/** Days that had a set, before today, newest first. */
async function pastDays(): Promise<string[]> {
  const db = supabaseAdmin();
  const today = gameDay();
  const rows = await fetchAll(
    (lo, hi) => db.from("categories").select("day").eq("slot", 1).gt("day", RESERVE_LAST_DAY).lt("day", today).order("day", { ascending: false }).range(lo, hi),
    "load archive days",
  );
  return rows.map((r) => r.day);
}

export async function listArchiveDays(userId: string): Promise<ArchiveDay[]> {
  const db = supabaseAdmin();
  const days = await pastDays();
  if (days.length === 0) return [];
  const matches = await fetchAll(
    (lo, hi) =>
      db
        .from("matches")
        .select("day, goals_for, goals_against")
        .eq("user_id", userId)
        .eq("status", "finished")
        .gte("day", days[days.length - 1] ?? days[0] ?? "")
        .order("day")
        .range(lo, hi),
    "load my archive matches",
  );
  const scoreBy = new Map(matches.map((m) => [m.day, { goalsFor: m.goals_for, goalsAgainst: m.goals_against }]));
  return days.map((day) => ({ day, mine: scoreBy.get(day) ?? null }));
}

/** A past day's questions and every answer. Null for today, the future or a day without a set. */
export async function getArchiveDay(userId: string, day: string): Promise<ArchiveDayView | null> {
  if (day >= gameDay()) return null;
  const db = supabaseAdmin();
  const days = await pastDays();
  const index = days.indexOf(day);
  if (index < 0) return null;

  const match = ensureMaybe(
    await db.from("matches").select("id, status, goals_for, goals_against").eq("user_id", userId).eq("day", day).maybeSingle(),
    "load my match",
  );
  const mineBySlot = new Map<number, string>();
  if (match) {
    const moves = ensure(
      await db.from("moves").select("slot, answer_id").eq("match_id", match.id).not("answer_id", "is", null),
      "load my moves",
    );
    const ids = moves.map((m) => m.answer_id).filter((id): id is string => id !== null);
    if (ids.length > 0) {
      const labels = new Map(
        ensure(await db.from("category_answers").select("id, label").in("id", ids), "load my labels").map((a) => [a.id, a.label]),
      );
      for (const m of moves) {
        const label = m.answer_id ? labels.get(m.answer_id) : undefined;
        if (label) mineBySlot.set(m.slot, label);
      }
    }
  }

  return {
    day,
    mine: match?.status === "finished" ? { goalsFor: match.goals_for, goalsAgainst: match.goals_against } : null,
    // `days` is newest first.
    previousDay: days[index + 1] ?? null,
    nextDay: days[index - 1] ?? null,
    categories: await loadDayAnswers(db, day, mineBySlot),
  };
}

