/** Public daily leaderboard: shaping of the rows from SQL `day_leaderboard`. */

export const LEADERBOARD_TOP = 10;

export interface LeaderboardRow {
  readonly place: number;
  readonly userId: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly meters: number;
  readonly isMe: boolean;
}

export interface DayLeaderboard {
  readonly players: number;
  readonly top: readonly LeaderboardRow[];
  /** The viewer's row when it falls outside the top; null if it is in the top or they didn't play. */
  readonly me: LeaderboardRow | null;
  /** The viewer's place, wherever it is; null if they didn't finish the day. */
  readonly myPlace: number | null;
}

export interface RawLeaderboardRow {
  readonly place: number;
  readonly user_id: string;
  readonly display_name: string;
  readonly avatar_url: string | null;
  readonly goals_for: number;
  readonly goals_against: number;
  readonly meters: number;
  readonly players: number;
}

/** Rows arrive ordered best first: the top N, then possibly the viewer's own row. */
export function shapeLeaderboard(rows: readonly RawLeaderboardRow[], userId: string, top = LEADERBOARD_TOP): DayLeaderboard {
  const all: LeaderboardRow[] = rows.map((r) => ({
    place: r.place,
    userId: r.user_id,
    name: r.display_name,
    avatarUrl: r.avatar_url,
    goalsFor: r.goals_for,
    goalsAgainst: r.goals_against,
    meters: r.meters,
    isMe: r.user_id === userId,
  }));
  const shown = all.slice(0, top);
  const mine = all.find((r) => r.isMe) ?? null;
  return {
    players: rows[0]?.players ?? 0,
    top: shown,
    me: mine && !shown.includes(mine) ? mine : null,
    myPlace: mine?.place ?? null,
  };
}
