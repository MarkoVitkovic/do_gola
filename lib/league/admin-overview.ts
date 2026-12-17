import { daysBetween, seasonWindow } from "./schedule";

/** Pure shaping for /admin/lige; the query lives in admin-overview-service.ts. */

export interface RawLeagueOverview {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly owner_name: string;
  readonly status: string;
  readonly absence_rule: string;
  readonly season_start: string | null;
  readonly season_end: string | null;
  readonly created_at: string;
  readonly members: number;
  readonly played_today: number;
  readonly last_match_day: string | null;
  readonly last_message_at: string | null;
  readonly messages: number;
}

export type LeagueHealth = "active" | "quiet" | "dormant" | "forming";

export interface LeagueOverview {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly ownerName: string;
  readonly forming: boolean;
  readonly strict: boolean;
  readonly members: number;
  readonly playedToday: number;
  /** Current season number and last day; null before the league's first day. */
  readonly season: number | null;
  readonly seasonEnd: string | null;
  readonly createdDay: string;
  /** Latest day with a finished member match or a chat message; null if none yet. */
  readonly lastActivity: string | null;
  readonly messages: number;
  readonly health: LeagueHealth;
}

/** No activity for this many days: the league looks abandoned. */
const DORMANT_DAYS = 7;

const zagrebDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Zagreb" });

export function shapeOverview(rows: readonly RawLeagueOverview[], today: string): LeagueOverview[] {
  return rows
    .map((r): LeagueOverview => {
      const messageDay = r.last_message_at ? zagrebDay(r.last_message_at) : null;
      const lastActivity =
        [r.last_match_day, messageDay].filter((d): d is string => d !== null).sort().at(-1) ?? null;
      const forming = r.status === "forming";
      const started = r.season_start !== null && r.season_start <= today;
      const window = started && r.season_start ? seasonWindow(r.season_start, today) : null;
      const health: LeagueHealth = forming
        ? "forming"
        : r.played_today > 0 || lastActivity === today
          ? "active"
          : lastActivity === null || daysBetween(lastActivity, today) >= DORMANT_DAYS
            ? "dormant"
            : "quiet";
      return {
        id: r.id,
        name: r.name,
        code: r.code,
        ownerName: r.owner_name,
        forming,
        strict: r.absence_rule === "strict",
        members: r.members,
        playedToday: r.played_today,
        season: window?.number ?? null,
        seasonEnd: window?.end ?? null,
        createdDay: zagrebDay(r.created_at),
        lastActivity,
        messages: r.messages,
        health,
      };
    })
    .sort(
      (a, b) =>
        (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") ||
        b.members - a.members ||
        a.name.localeCompare(b.name, "hr"),
    );
}
