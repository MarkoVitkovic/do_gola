import "server-only";
import { addDays, gameDay } from "./day";
import { ensure } from "./errors";
import { TOTAL_SLOTS } from "./game/engine";
import { RESERVE_FIRST_DAY, RESERVE_LAST_DAY } from "./reserve";
import { supabaseAdmin } from "./supabase/admin";

/** How far ahead the admin page looks. */
export const COVERAGE_DAYS = 14;

export interface DayCoverage {
  readonly day: string;
  /** Categories imported for the day; TOTAL_SLOTS means a complete set. */
  readonly slots: number;
}

export interface SetCoverage {
  readonly days: readonly DayCoverage[];
  /** Complete reserve sets waiting to fill a missing day. */
  readonly reserves: number;
}

/** Counts only: never reads prompts or answers, so the admin (also a player) can look. */
export async function loadSetCoverage(days = COVERAGE_DAYS): Promise<SetCoverage> {
  const db = supabaseAdmin();
  const today = gameDay();
  const last = addDays(today, days - 1);
  const [ahead, reserve] = await Promise.all([
    db.from("categories").select("day").gte("day", today).lte("day", last),
    db.from("categories").select("day").gte("day", RESERVE_FIRST_DAY).lte("day", RESERVE_LAST_DAY),
  ]);

  const count = (rows: readonly { day: string }[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.day, (counts.get(r.day) ?? 0) + 1);
    return counts;
  };
  const aheadCounts = count(ensure(ahead, "load set coverage"));
  const reserveCounts = count(ensure(reserve, "load reserve sets"));

  return {
    days: Array.from({ length: days }, (_, i) => {
      const day = addDays(today, i);
      return { day, slots: aheadCounts.get(day) ?? 0 };
    }),
    reserves: [...reserveCounts.values()].filter((n) => n === TOTAL_SLOTS).length,
  };
}

export interface SetWarning {
  readonly tomorrow: string;
  readonly reserves: number;
}

/** Null while tomorrow has a complete set. */
export async function loadSetWarning(): Promise<SetWarning | null> {
  const { days, reserves } = await loadSetCoverage(2);
  const tomorrow = days[1];
  if (!tomorrow || tomorrow.slots >= TOTAL_SLOTS) return null;
  return { tomorrow: tomorrow.day, reserves };
}
