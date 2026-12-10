import "server-only";
import { ensure } from "./errors";
import { type DayLeaderboard, LEADERBOARD_TOP, shapeLeaderboard } from "./game/leaderboard";
import { supabaseAdmin } from "./supabase/admin";

const EMPTY: DayLeaderboard = { players: 0, top: [], me: null, myPlace: null };

/**
 * The day's public leaderboard. Shows only scores, names and avatars, never answers, so it is safe
 * for any day; callers still only show today's once the viewer has finished.
 */
export async function loadDayLeaderboard(day: string, userId: string): Promise<DayLeaderboard> {
  const { data, error } = await supabaseAdmin().rpc("day_leaderboard", {
    p_day: day,
    p_user: userId,
    p_limit: LEADERBOARD_TOP,
  });
  if (error?.code === "PGRST202") {
    // Before migration 0011 the function doesn't exist; show nothing rather than break the page.
    console.error("day_leaderboard missing: run migration 0011");
    return EMPTY;
  }
  return shapeLeaderboard(ensure({ data, error }, "load day leaderboard"), userId);
}
