import "server-only";
import { cache } from "react";
import { addDays, gameDay } from "./day";
import { ensure, ensureMaybe } from "./errors";
import { streakInfo } from "./league/insights";
import { supabaseAdmin } from "./supabase/admin";

const STREAK_LOOKBACK_DAYS = 400;

export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly createdAt: string;
  readonly streak: number;
  /** Missing today wouldn't end the streak: the shield is ready. */
  readonly streakProtected: boolean;
  /** When the streak shield can be used again; null if ready or there is no streak. */
  readonly shieldReadyOn: string | null;
  /** Yesterday was missed and the shield kept the streak alive: today is the last chance. */
  readonly shieldedYesterday: boolean;
  readonly playedToday: boolean;
  readonly isAdmin: boolean;
}

/** Memoized per request: the layout and the profile page both need it. */
export const loadProfile = cache(async (userId: string): Promise<Profile | null> => {
  const db = supabaseAdmin();
  const today = gameDay();
  const [profileRow, dayRows] = await Promise.all([
    // "*" rather than naming avatar_url: keeps every page working even before migration 0004 runs.
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db
      .from("matches")
      .select("day")
      .eq("user_id", userId)
      .eq("status", "finished")
      .gte("day", addDays(today, -STREAK_LOOKBACK_DAYS))
      .lte("day", today),
  ]);

  const profile = ensureMaybe(profileRow, "load profile");
  if (!profile) return null;
  const days = new Set(ensure(dayRows, "load played days").map((r) => r.day));
  const streak = streakInfo(days, today);

  return {
    id: profile.id,
    name: profile.display_name,
    avatarUrl: profile.avatar_url ?? null,
    createdAt: profile.created_at,
    streak: streak.count,
    streakProtected: streak.protectedToday,
    shieldReadyOn: streak.shieldReadyOn,
    shieldedYesterday: streak.shielded[0] === addDays(today, -1),
    playedToday: days.has(today),
    // Undefined before migration 0005 runs.
    isAdmin: profile.is_admin === true,
  };
});
