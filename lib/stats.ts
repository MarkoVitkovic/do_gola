import "server-only";
import { addDays, gameDay, monthStart } from "./day";
import { ensure } from "./errors";
import { compareScores, POINTS } from "./game/result";
import { supabaseAdmin } from "./supabase/admin";

export interface SoloSummary {
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  readonly points: number;
  readonly streak: number;
  readonly playedToday: boolean;
}

/** Solo "season" = the calendar month, every day against prosječni igrač dana. */
export async function soloSummary(userId: string): Promise<SoloSummary> {
  const db = supabaseAdmin();
  const today = gameDay();
  const from = monthStart(today);

  const [matchRows, benchRows, recentRows] = await Promise.all([
    db.from("matches").select("day, goals_for, goals_against").eq("user_id", userId).eq("status", "finished").gte("day", from).lte("day", today),
    db.rpc("day_benchmarks", { p_from: from, p_to: today }),
    db.from("matches").select("day").eq("user_id", userId).eq("status", "finished").gte("day", addDays(today, -400)).order("day", { ascending: false }),
  ]);

  const benchmarks = new Map(
    ensure(benchRows, "load benchmarks").map((b) => [b.day, { goalsFor: b.goals_for, goalsAgainst: b.goals_against }]),
  );

  let won = 0;
  let drawn = 0;
  let lost = 0;
  let points = 0;
  for (const m of ensure(matchRows, "load solo matches")) {
    const bench = benchmarks.get(m.day) ?? { goalsFor: 0, goalsAgainst: 0 };
    const result = compareScores({ goalsFor: m.goals_for, goalsAgainst: m.goals_against }, bench);
    points += POINTS[result];
    if (result === "W") won += 1;
    else if (result === "D") drawn += 1;
    else lost += 1;
  }

  const days = new Set(ensure(recentRows, "load streak").map((r) => r.day));
  const playedToday = days.has(today);
  // A streak survives until midnight: if today isn't played yet, count from yesterday.
  let cursor = playedToday ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return { played: won + drawn + lost, won, drawn, lost, points, streak, playedToday };
}
