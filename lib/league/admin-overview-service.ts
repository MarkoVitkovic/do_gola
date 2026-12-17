import "server-only";
import { gameDay } from "../day";
import { ensure } from "../errors";
import { RESERVE_LAST_DAY } from "../reserve";
import { supabaseAdmin } from "../supabase/admin";
import { type LeagueOverview, shapeOverview } from "./admin-overview";

/** Every league, for /admin/lige. Callers must check isAdmin first. */
export async function loadLeagueOverview(): Promise<{ readonly today: string; readonly leagues: LeagueOverview[] }> {
  const today = gameDay();
  const rows = ensure(
    await supabaseAdmin().rpc("admin_league_overview", { p_today: today, p_from: RESERVE_LAST_DAY }),
    "load league overview",
  );
  return { today, leagues: shapeOverview(rows, today) };
}
