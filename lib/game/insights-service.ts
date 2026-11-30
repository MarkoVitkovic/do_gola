import "server-only";
import { ensure } from "../errors";
import { getLeagueDetail, listMyLeagues } from "../league/service";
import { soloSummary } from "../stats";
import type { AdminClient } from "../supabase/admin";
import type { CategoryRow } from "../supabase/database.types";
import type { MatchState } from "./engine";
import { buildAnswerStats, buildHistogram, type CategoryInsight, type DayInsights, standingAmong } from "./insights";
import type { Result } from "./result";
import type { LeagueGlance, MoveView, PlayerGlance } from "./view";

/** Leagues shown on the result screen; the full list lives on /lige. */
const GLANCE_LEAGUES = 3;

/**
 * Reveals every answer of the categories the player has seen today.
 * Callers must only use it once the player's own match is finished.
 */
export async function loadDayInsights(
  db: AdminClient,
  day: string,
  state: MatchState,
  history: readonly MoveView[],
  categories: ReadonlyMap<number, CategoryRow>,
): Promise<DayInsights> {
  const played = history.flatMap((move) => {
    const category = categories.get(move.slot);
    return category ? [{ move, category }] : [];
  });
  const categoryIds = played.map((p) => p.category.id);

  const [diffRows, countRows, answerRows] = await Promise.all([
    db.rpc("day_goal_diffs", { p_day: day }),
    db.rpc("day_answer_counts", { p_day: day }),
    categoryIds.length > 0
      ? db.from("category_answers").select("id, category_id, label, prior_share").in("category_id", categoryIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const diffs = ensure(diffRows, "load goal diffs").map((r) => ({ goalDiff: r.goal_diff, players: r.players }));
  const playersByAnswer = new Map(ensure(countRows, "load answer counts").map((r) => [r.answer_id, r.players]));
  const answers = ensure(answerRows, "load day answers");

  const myGoalDiff = state.goalsFor - state.goalsAgainst;
  const categoryInsights: CategoryInsight[] = played.map(({ move, category }) => {
    const candidates = answers
      .filter((a) => a.category_id === category.id)
      .map((a) => ({ id: a.id, label: a.label, priorShare: a.prior_share }));
    return { slot: move.slot, prompt: category.prompt, ...buildAnswerStats(candidates, playersByAnswer, move.matchedLabel) };
  });

  return {
    myGoalDiff,
    standing: standingAmong(diffs, myGoalDiff),
    histogram: buildHistogram(diffs),
    categories: categoryInsights,
  };
}

const INVERT: Readonly<Record<Result, Result>> = { W: "L", D: "D", L: "W" };

export async function loadPlayerGlance(userId: string): Promise<PlayerGlance> {
  const [solo, leagues] = await Promise.all([soloSummary(userId), listMyLeagues(userId)]);
  const details = await Promise.all(
    leagues.slice(0, GLANCE_LEAGUES).map((league) => getLeagueDetail(userId, league.id)),
  );

  const glances: LeagueGlance[] = details.flatMap((detail) => {
    if (!detail) return [];
    const index = detail.standings.findIndex((row) => row.playerId === userId);
    const fixture = detail.today.find((f) => f.mySide !== null);
    const todayDuel = fixture
      ? {
          opponent: fixture.mySide === "home" ? fixture.awayName : fixture.homeName,
          result: fixture.score
            ? fixture.mySide === "home"
              ? fixture.score.homeResult
              : INVERT[fixture.score.homeResult]
            : null,
        }
      : null;
    return [
      {
        id: detail.league.id,
        name: detail.league.name,
        position: detail.league.status === "forming" || index < 0 ? null : index + 1,
        size: detail.members.length,
        todayDuel,
      },
    ];
  });

  const { played, won, drawn, lost, points } = solo;
  return { streak: solo.streak, month: { played, won, drawn, lost, points }, leagues: glances };
}
