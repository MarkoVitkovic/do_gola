import "server-only";
import { gameDay } from "./day";
import { ensure, fetchAll } from "./errors";
import { buildPlayerStats, type PlayerStats, type StatsMove } from "./player-stats";
import { supabaseAdmin } from "./supabase/admin";

const ID_CHUNK = 200;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Everything on /statistika. Only finished matches count, so nothing from a match still being
 * played (or today's categories the player hasn't reached) can show up.
 */
export async function loadPlayerStats(userId: string): Promise<PlayerStats> {
  const db = supabaseAdmin();
  const today = gameDay();

  const matchRows = await fetchAll(
    (from, to) =>
      db
        .from("matches")
        .select("id, day, goals_for, goals_against")
        .eq("user_id", userId)
        .eq("status", "finished")
        .lte("day", today)
        .order("day")
        .range(from, to),
    "load stats matches",
  );
  if (matchRows.length === 0) return buildPlayerStats([], [], new Map());

  const matchIds = matchRows.map((m) => m.id);
  const firstDay = matchRows[0]?.day ?? today;

  const [moveRows, benchRows] = await Promise.all([
    Promise.all(
      chunks(matchIds, ID_CHUNK).map((ids) =>
        fetchAll(
          (from, to) =>
            db
              .from("moves")
              .select("match_id, category_id, slot, served_at, answered_at, raw_answer, answer_id, share, meters")
              .in("match_id", ids)
              .not("answered_at", "is", null)
              .order("id")
              .range(from, to),
          "load stats moves",
        ),
      ),
    ).then((parts) => parts.flat()),
    db.rpc("day_benchmarks", { p_from: firstDay, p_to: today }),
  ]);

  const categoryIds = [...new Set(moveRows.map((m) => m.category_id))];
  const answerIds = [...new Set(moveRows.map((m) => m.answer_id).filter((id): id is string => id !== null))];
  const [categories, answers] = await Promise.all([
    Promise.all(
      chunks(categoryIds, ID_CHUNK).map(async (ids) =>
        ensure(await db.from("categories").select("id, prompt").in("id", ids), "load stats categories"),
      ),
    ).then((parts) => parts.flat()),
    Promise.all(
      chunks(answerIds, ID_CHUNK).map(async (ids) =>
        ensure(await db.from("category_answers").select("id, label").in("id", ids), "load stats answers"),
      ),
    ).then((parts) => parts.flat()),
  ]);
  const promptOf = new Map(categories.map((c) => [c.id, c.prompt]));
  const labelOf = new Map(answers.map((a) => [a.id, a.label]));

  const moves: StatsMove[] = moveRows.map((m) => ({
    matchId: m.match_id,
    slot: m.slot,
    prompt: promptOf.get(m.category_id) ?? "",
    label: m.answer_id ? (labelOf.get(m.answer_id) ?? null) : null,
    rawAnswer: m.raw_answer,
    share: m.share,
    meters: m.meters,
    responseMs: m.answered_at ? Date.parse(m.answered_at) - Date.parse(m.served_at) : null,
  }));

  const benchmarks = new Map(
    ensure(benchRows, "load stats benchmarks").map((b) => [b.day, { goalsFor: b.goals_for, goalsAgainst: b.goals_against }]),
  );

  return buildPlayerStats(
    matchRows.map((m) => ({ id: m.id, day: m.day, goalsFor: m.goals_for, goalsAgainst: m.goals_against })),
    moves,
    benchmarks,
  );
}
