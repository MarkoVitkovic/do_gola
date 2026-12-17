import "server-only";
import { addDays, gameDay } from "../day";
import { AppError, ensure, ensureMaybe, ensureOk, fetchAll } from "../errors";
import { finishWithTimeouts, type Half, type MatchState } from "../game/engine";
import { loadDayAnswers } from "../game/day-answers";
import type { CategoryInsight } from "../game/insights";
import { compareScores, type Result, type Score } from "../game/result";
import { type AdminClient, supabaseAdmin } from "../supabase/admin";
import type { AbsenceRuleEnum, FixtureRow, LeagueRow, MatchRow } from "../supabase/database.types";
import {
  LEAGUE_MAX_PLAYERS,
  LEAGUE_MIN_PLAYERS,
  type PlannedFixture,
  planDays,
  SEASON_DAYS,
  type SeasonWindow,
  seasonWindow,
} from "./schedule";
import {
  type Awards,
  computeAwards,
  type DatedFixture,
  positionChanges,
  recentForm,
  streakFromDays,
  type TeamCategory,
  teamCategories,
  type TeamMove,
} from "./insights";
import { buildStandings, scoreFixture, type StandingRow } from "./standings";
import { loadReactions } from "./chat";
import type { FixtureReactions } from "./chat-core";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const UNIQUE_VIOLATION = "23505";

export interface LeagueSummary {
  readonly id: string;
  readonly name: string;
  readonly status: LeagueRow["status"];
  readonly memberCount: number;
}

export interface TodayFixture {
  readonly id: string;
  readonly homeId: string;
  /** null = "prosječni igrač dana". */
  readonly awayId: string | null;
  readonly homeName: string;
  readonly awayName: string;
  readonly involvesMe: boolean;
  readonly mySide: "home" | "away" | null;
  /** Whether each side has finished today; the score itself stays hidden until both have. */
  readonly homePlayed: boolean;
  readonly awayPlayed: boolean;
  /** null until both sides have finished today's match. */
  readonly score: { readonly home: Score; readonly away: Score; readonly homeResult: Result } | null;
}

export interface TableRow extends StandingRow {
  /** Places gained (+) or lost (−) since yesterday's table. */
  readonly movement: number;
  /** Last results, oldest first. */
  readonly form: readonly Result[];
  readonly streak: number;
  readonly playedToday: boolean;
}

export interface TodayStatus {
  readonly finished: number;
  readonly total: number;
  readonly waiting: readonly string[];
}

/** Today's answers of the league. Locked until the viewer has finished their own match. */
export type TeamDay =
  | { readonly status: "locked" }
  | {
      readonly status: "open";
      readonly categories: readonly TeamCategory[];
      readonly awards: Awards;
    };

/** Player id -> profile picture URL; players without one are absent. */
export type AvatarMap = Readonly<Record<string, string>>;

function avatarMap(rows: readonly { readonly id: string; readonly avatar_url: string | null }[]): AvatarMap {
  return Object.fromEntries(rows.flatMap((r) => (r.avatar_url ? [[r.id, r.avatar_url]] : [])));
}

export interface LeagueDetail {
  readonly league: LeagueRow;
  /** False when an admin looks at a league they are not in. */
  readonly viewerIsMember: boolean;
  readonly avatars: AvatarMap;
  readonly isOwner: boolean;
  readonly ownerName: string;
  readonly members: readonly { readonly id: string; readonly name: string }[];
  readonly standings: readonly StandingRow[];
  readonly table: readonly TableRow[];
  readonly today: readonly TodayFixture[];
  /** Emoji reactions on today's duels. */
  readonly reactions: FixtureReactions;
  readonly todayStatus: TodayStatus;
  readonly teamDay: TeamDay;
  readonly round: number | null;
  readonly totalRounds: number | null;
  /** The season being played today; null before the league's first day. */
  readonly season: SeasonWindow | null;
  readonly champions: readonly ChampionRow[];
}

function generateCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** Fisher–Yates, so the schedule doesn't depend on join order. */
function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  const random = crypto.getRandomValues(new Uint32Array(result.length));
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = (random[i] ?? 0) % (i + 1);
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

function scoreOf(row: MatchRow): Score {
  if (row.status === "finished") return { goalsFor: row.goals_for, goalsAgainst: row.goals_against };
  // A past match left in progress is played out with timeouts, exactly as if the timer ran on.
  const state: MatchState = {
    half: (row.half === 2 ? 2 : 1) as Half,
    slot: row.slot,
    ball: row.ball,
    phase: row.phase,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    finished: false,
  };
  return finishWithTimeouts(state);
}

async function memberIds(db: AdminClient, leagueId: string): Promise<string[]> {
  const rows = ensure(await db.from("league_members").select("user_id").eq("league_id", leagueId), "load members");
  return rows.map((r) => r.user_id);
}

export async function listMyLeagues(userId: string): Promise<LeagueSummary[]> {
  const db = supabaseAdmin();
  const memberships = ensure(
    await db.from("league_members").select("league_id").eq("user_id", userId),
    "load memberships",
  );
  if (memberships.length === 0) return [];

  const ids = memberships.map((m) => m.league_id);
  const [leagues, members] = await Promise.all([
    db.from("leagues").select("*").in("id", ids).order("created_at", { ascending: false }),
    db.from("league_members").select("league_id").in("league_id", ids),
  ]);
  const leagueRows = ensure(leagues, "load leagues");
  const counts = new Map<string, number>();
  for (const m of ensure(members, "count members")) counts.set(m.league_id, (counts.get(m.league_id) ?? 0) + 1);

  return leagueRows.map((l) => ({ id: l.id, name: l.name, status: l.status, memberCount: counts.get(l.id) ?? 0 }));
}

export async function createLeague(userId: string, name: string, absenceRule: AbsenceRuleEnum): Promise<string> {
  const db = supabaseAdmin();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await db
      .from("leagues")
      .insert({ name, owner_id: userId, absence_rule: absenceRule, code: generateCode() })
      .select("id")
      .single();
    if (error?.code === UNIQUE_VIOLATION) continue;
    const league = ensure({ data, error }, "create league");
    ensureOk(await db.from("league_members").insert({ league_id: league.id, user_id: userId }), "add owner");
    return league.id;
  }
  throw new Error("Could not generate a unique league code");
}

/**
 * Takes a departing player (account deletion) out of every league. Ownership passes to the
 * longest-standing remaining member, a league left empty is deleted, and a running league is
 * rescheduled from tomorrow without the player. Fixtures up to today stay, so nobody loses
 * points already earned against them.
 */
export async function leaveAllLeagues(userId: string): Promise<void> {
  const db = supabaseAdmin();
  const memberships = ensure(
    await db.from("league_members").select("league_id").eq("user_id", userId),
    "load memberships",
  );

  for (const { league_id: leagueId } of memberships) {
    const league = ensure(await db.from("leagues").select("*").eq("id", leagueId).single(), "load league");
    const others = ensure(
      await db
        .from("league_members")
        .select("user_id")
        .eq("league_id", leagueId)
        .neq("user_id", userId)
        .order("joined_at"),
      "load members",
    ).map((m) => m.user_id);

    if (others.length === 0) {
      ensureOk(await db.from("leagues").delete().eq("id", leagueId), "delete empty league");
      continue;
    }
    if (league.owner_id === userId) {
      ensureOk(await db.from("leagues").update({ owner_id: others[0] }).eq("id", leagueId), "transfer league");
    }
    ensureOk(
      await db.from("league_members").delete().eq("league_id", leagueId).eq("user_id", userId),
      "leave league",
    );
    if (league.status !== "forming" && league.season_end) {
      if (others.length >= LEAGUE_MIN_PLAYERS) {
        const current = await extendSchedule(db, league, others);
        await rescheduleFromTomorrow(db, current, others);
      } else {
        // A lone player has nobody to face: clear the schedule until someone joins.
        ensureOk(
          await db.rpc("reschedule_league", {
            p_league_id: leagueId,
            p_from: addDays(gameDay(), 1),
            p_fixtures: [],
            p_season_end: league.season_end,
          }),
          "clear schedule",
        );
      }
    }
  }
}

export async function joinLeague(userId: string, rawCode: string): Promise<string> {
  const db = supabaseAdmin();
  const code = rawCode.trim().toUpperCase();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("code", code).maybeSingle(), "find league");
  if (!league) throw new AppError("not_found", "Liga s tim kodom ne postoji.");

  const members = await memberIds(db, league.id);
  if (members.includes(userId)) return league.id;
  if (members.length >= LEAGUE_MAX_PLAYERS) throw new AppError("full", "Liga je popunjena.");

  ensureOk(await db.from("league_members").insert({ league_id: league.id, user_id: userId }), "join league");
  if (league.status === "forming") return league.id;

  // Joining a running league: keep everything up to today, and reschedule the rest of the
  // current season from tomorrow with everyone in it. The newcomer starts on 0 points.
  try {
    const current = await extendSchedule(db, league, members);
    await rescheduleFromTomorrow(db, current, [...members, userId]);
  } catch (error) {
    await db.from("league_members").delete().eq("league_id", league.id).eq("user_id", userId);
    throw error;
  }
  return league.id;
}

async function rescheduleFromTomorrow(db: AdminClient, league: LeagueRow, players: readonly string[]): Promise<void> {
  if (!league.season_start || !league.season_end) return;
  const tomorrow = addDays(gameDay(), 1);
  const season = seasonWindow(league.season_start, tomorrow);
  const fixtures = planDays(players, tomorrow, season.end, season.start, shuffle);
  ensureOk(
    await db.rpc("reschedule_league", {
      p_league_id: league.id,
      p_from: tomorrow,
      p_fixtures: fixtures,
      p_season_end: season.end > league.season_end ? season.end : league.season_end,
    }),
    "reschedule league",
  );
}

export async function startSeason(userId: string, leagueId: string): Promise<void> {
  const db = supabaseAdmin();
  const league = ensure(await db.from("leagues").select("*").eq("id", leagueId).single(), "load league");
  if (league.owner_id !== userId) throw new AppError("forbidden", "Ligu može pokrenuti samo osnivač.");
  if (league.status !== "forming") throw new AppError("started", "Liga je već pokrenuta.");

  const players = await memberIds(db, leagueId);
  if (players.length < LEAGUE_MIN_PLAYERS) {
    throw new AppError("too_few", `Za početak treba barem ${LEAGUE_MIN_PLAYERS} igrača.`);
  }

  // The first season starts tomorrow; later seasons are appended by extendSchedule.
  const start = addDays(gameDay(), 1);
  const season = seasonWindow(start, start);

  // Claim the league first so two parallel clicks can't create two schedules.
  const claimed = ensure(
    await db
      .from("leagues")
      .update({ status: "active", season_start: start, season_end: season.end })
      .eq("id", leagueId)
      .eq("status", "forming")
      .select("id"),
    "start league",
  );
  if (claimed.length === 0) throw new AppError("started", "Liga je već pokrenuta.");

  const fixtures = planDays(players, season.start, season.end, season.start, shuffle).map((f) => ({
    league_id: leagueId,
    ...f,
  }));
  const { error } = await db.from("fixtures").insert(fixtures);
  if (error) {
    await db.from("leagues").update({ status: "forming", season_start: null, season_end: null }).eq("id", leagueId);
    throw new Error(`insert fixtures: ${error.message}`);
  }
}

/** How far back streaks are counted. */
const STREAK_LOOKBACK_DAYS = 400;

/**
 * Leagues run forever in 30-day seasons: whole seasons are appended once the schedule runs
 * out. Runs lazily when a league is viewed and also backfills days nobody opened it, so
 * absences on those days still count. Always covers tomorrow.
 */
async function extendSchedule(db: AdminClient, league: LeagueRow, players: readonly string[]): Promise<LeagueRow> {
  if (league.status !== "active" || !league.season_start || !league.season_end) return league;
  if (players.length < LEAGUE_MIN_PLAYERS) return league;
  const horizon = addDays(gameDay(), 1);
  if (league.season_end >= horizon) return league;

  const from = addDays(league.season_end, 1);
  const fixtures: PlannedFixture[] = [];
  let end = league.season_end;
  while (end < horizon) {
    const season = seasonWindow(league.season_start, addDays(end, 1));
    fixtures.push(...planDays(players, season.start, season.end, season.start, shuffle));
    end = season.end;
  }

  // Concurrent viewers may both extend; the function replaces everything from `from`, so the
  // last writer wins and the schedule stays consistent.
  ensureOk(
    await db.rpc("reschedule_league", { p_league_id: league.id, p_from: from, p_fixtures: fixtures, p_season_end: end }),
    "extend schedule",
  );
  return { ...league, season_end: end };
}

/**
 * `asAdmin` lets an admin open any league read-only (viewerIsMember false); the page then hides the
 * chat and reactions, which belong to the members.
 */
export async function getLeagueDetail(userId: string, leagueId: string, asAdmin = false): Promise<LeagueDetail | null> {
  const db = supabaseAdmin();
  const loaded = ensureMaybe(await db.from("leagues").select("*").eq("id", leagueId).maybeSingle(), "load league");
  if (!loaded) return null;

  const ids = await memberIds(db, leagueId);
  const viewerIsMember = ids.includes(userId);
  if (!viewerIsMember && !asAdmin) return null;

  const league = await extendSchedule(db, loaded, ids);
  const today = gameDay();
  const [profileRows, recentRows] = await Promise.all([
    db.from("profiles").select("id, display_name, avatar_url").in("id", ids),
    // Up to 20 players x 400 days: well past the row cap.
    fetchAll(
      (from, to) =>
        db
          .from("matches")
          .select("id, user_id, day")
          .in("user_id", ids)
          .eq("status", "finished")
          .gte("day", addDays(today, -STREAK_LOOKBACK_DAYS))
          .lte("day", today)
          .order("id")
          .range(from, to),
      "load recent matches",
    ),
  ]);
  const profiles = ensure(profileRows, "load profiles");
  const members = profiles
    .map((p) => ({ id: p.id, name: p.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "hr"));
  const nameOf = (id: string | null): string =>
    id === null ? "Prosječni igrač dana" : (members.find((m) => m.id === id)?.name ?? "Bivši igrač");

  const recent = recentRows;
  const daysBy = new Map<string, Set<string>>();
  for (const m of recent) daysBy.set(m.user_id, (daysBy.get(m.user_id) ?? new Set<string>()).add(m.day));
  const finishedTodayIds = new Set(recent.filter((m) => m.day === today).map((m) => m.user_id));

  const todayStatus: TodayStatus = {
    finished: finishedTodayIds.size,
    total: members.length,
    waiting: members.filter((m) => !finishedTodayIds.has(m.id)).map((m) => m.name),
  };

  // Spoiler guard: the league's answers for today unlock only once the viewer has played.
  const teamDay: TeamDay = finishedTodayIds.has(userId)
    ? await loadTeamDay(
        db,
        today,
        recent.filter((m) => m.day === today),
        nameOf,
      )
    : { status: "locked" };

  const decorate = (
    rows: readonly StandingRow[],
    movement: ReadonlyMap<string, number>,
    form: ReadonlyMap<string, readonly Result[]>,
  ): TableRow[] =>
    rows.map((row) => ({
      ...row,
      movement: movement.get(row.playerId) ?? 0,
      form: form.get(row.playerId) ?? [],
      streak: streakFromDays(daysBy.get(row.playerId) ?? new Set<string>(), today),
      playedToday: finishedTodayIds.has(row.playerId),
    }));

  const base = {
    league,
    viewerIsMember,
    avatars: avatarMap(profiles),
    isOwner: league.owner_id === userId,
    ownerName: nameOf(league.owner_id),
    members,
    todayStatus,
    teamDay,
  };

  const champions = await loadChampions(db, league, members, nameOf);

  if (!league.season_start || !league.season_end || today < league.season_start) {
    const standings = buildStandings(members, [], league.absence_rule);
    return {
      ...base,
      standings,
      table: decorate(standings, new Map(), new Map()),
      today: [],
      reactions: {},
      round: null,
      totalRounds: null,
      season: null,
      champions,
    };
  }

  // Only the current season counts: points reset every 30 days.
  const season = seasonWindow(league.season_start, today);
  const { fixtures, matchBy, benchmarks } = await loadWindow(db, leagueId, ids, season.start, today);
  const completed = completedFixtures(fixtures, matchBy, benchmarks, today);

  const finishedToday = (id: string): Score | null => {
    const row = matchBy.get(`${id}|${today}`);
    return row?.status === "finished" ? { goalsFor: row.goals_for, goalsAgainst: row.goals_against } : null;
  };

  const todayFixtures: TodayFixture[] = fixtures
    .filter((f) => f.day === today)
    .map((f): TodayFixture => {
      const home = finishedToday(f.home_id);
      const away = f.away_id === null ? (benchmarks.get(today) ?? null) : finishedToday(f.away_id);
      return {
        id: f.id,
        homeId: f.home_id,
        awayId: f.away_id,
        homeName: nameOf(f.home_id),
        awayName: nameOf(f.away_id),
        involvesMe: f.home_id === userId || f.away_id === userId,
        mySide: f.home_id === userId ? "home" : f.away_id === userId ? "away" : null,
        homePlayed: home !== null,
        awayPlayed: f.away_id === null ? true : away !== null,
        score: home && away ? { home, away, homeResult: compareScores(home, away) } : null,
      };
    })
    .sort((a, b) => Number(b.involvesMe) - Number(a.involvesMe));

  const standings = buildStandings(members, completed, league.absence_rule);
  const yesterday = addDays(today, -1);
  const before = buildStandings(
    members,
    completed.filter((f) => f.day < yesterday),
    league.absence_rule,
  );
  const playedYesterday = completed.some((f) => f.day === yesterday);
  const movement = playedYesterday ? positionChanges(standings, before) : new Map<string, number>();

  return {
    ...base,
    standings,
    table: decorate(standings, movement, recentForm(completed, league.absence_rule)),
    today: todayFixtures,
    reactions: await loadReactions(
      db,
      todayFixtures.map((f) => f.id),
      userId,
      (id) => nameOf(id),
    ),
    round: fixtures.find((f) => f.day === today)?.round ?? null,
    totalRounds: SEASON_DAYS,
    season,
    champions,
  };
}

interface WindowData {
  readonly fixtures: FixtureRow[];
  readonly matchBy: ReadonlyMap<string, MatchRow>;
  readonly benchmarks: ReadonlyMap<string, Score>;
}

/** Fixtures, matches and daily benchmarks for days `from`..`to`. */
async function loadWindow(
  db: AdminClient,
  leagueId: string,
  ids: readonly string[],
  from: string,
  to: string,
): Promise<WindowData> {
  // A season is small (at most 30 days x 10 fixtures, 20 players), but page past the row cap anyway.
  const [fixtures, matches, benchRows] = await Promise.all([
    fetchAll(
      (lo, hi) =>
        db.from("fixtures").select("*").eq("league_id", leagueId).gte("day", from).lte("day", to).order("id").range(lo, hi),
      "load fixtures",
    ),
    fetchAll(
      (lo, hi) =>
        db.from("matches").select("*").in("user_id", ids).gte("day", from).lte("day", to).order("id").range(lo, hi),
      "load matches",
    ),
    fetchAll((lo, hi) => db.rpc("day_benchmarks", { p_from: from, p_to: to }).order("day").range(lo, hi), "load benchmarks"),
  ]);
  return {
    fixtures,
    matchBy: new Map(matches.map((m) => [`${m.user_id}|${m.day}`, m])),
    benchmarks: new Map(benchRows.map((b) => [b.day, { goalsFor: b.goals_for, goalsAgainst: b.goals_against }])),
  };
}

/** Fixtures of days before `today`, with each side's score (null = did not play). */
function completedFixtures(
  fixtures: readonly FixtureRow[],
  matchBy: ReadonlyMap<string, MatchRow>,
  benchmarks: ReadonlyMap<string, Score>,
  today: string,
): (DatedFixture & { readonly id: string })[] {
  return fixtures
    .filter((f) => f.day < today)
    .map((f) => {
      const home = matchBy.get(`${f.home_id}|${f.day}`);
      const away = f.away_id ? matchBy.get(`${f.away_id}|${f.day}`) : undefined;
      return {
        id: f.id,
        day: f.day,
        homeId: f.home_id,
        awayId: f.away_id,
        home: home ? scoreOf(home) : null,
        away: f.away_id === null ? (benchmarks.get(f.day) ?? { goalsFor: 0, goalsAgainst: 0 }) : away ? scoreOf(away) : null,
      };
    });
}

export interface ChampionRow {
  readonly playerId: string;
  readonly name: string;
  readonly titles: number;
  readonly seasons: readonly number[];
}

/**
 * Records the champion of every finished season that is not recorded yet (lazily, on view),
 * then returns the honours table: most titles first.
 */
async function loadChampions(
  db: AdminClient,
  league: LeagueRow,
  members: readonly { readonly id: string; readonly name: string }[],
  nameOf: (id: string | null) => string,
): Promise<ChampionRow[]> {
  const seasons = await db.from("league_seasons").select("number, champion_id").eq("league_id", league.id).order("number");
  // Table missing (migration 0006 not run): the league still works, just without champions.
  if (seasons.error?.code === "PGRST205" || seasons.error?.code === "42P01") return [];
  const recorded = ensure(seasons, "load seasons");

  const today = gameDay();
  if (league.season_start && today >= league.season_start) {
    const current = seasonWindow(league.season_start, today).number;
    const known = new Set(recorded.map((r) => r.number));
    const ids = members.map((m) => m.id);
    for (let number = 1; number < current; number += 1) {
      if (known.has(number)) continue;
      const season: SeasonWindow = seasonWindow(league.season_start, addDays(league.season_start, (number - 1) * SEASON_DAYS));
      const data = await loadWindow(db, league.id, ids, season.start, season.end);
      const completed = completedFixtures(data.fixtures, data.matchBy, data.benchmarks, addDays(season.end, 1));
      const top = buildStandings(members, completed, league.absence_rule)[0];
      const champion = top && top.played > 0 ? top : null;
      ensureOk(
        await db.from("league_seasons").upsert(
          {
            league_id: league.id,
            number,
            start_day: season.start,
            end_day: season.end,
            champion_id: champion?.playerId ?? null,
            champion_points: champion?.points ?? null,
          },
          { onConflict: "league_id,number", ignoreDuplicates: true },
        ),
        "record champion",
      );
      recorded.push({ number, champion_id: champion?.playerId ?? null });
    }
  }

  const byPlayer = new Map<string, number[]>();
  for (const r of recorded) {
    if (r.champion_id) byPlayer.set(r.champion_id, [...(byPlayer.get(r.champion_id) ?? []), r.number]);
  }
  return [...byPlayer.entries()]
    .map(([playerId, seasons]) => ({ playerId, name: nameOf(playerId), titles: seasons.length, seasons }))
    .sort((a, b) => b.titles - a.titles || Math.max(...b.seasons) - Math.max(...a.seasons));
}

async function loadTeamDay(
  db: AdminClient,
  today: string,
  finishedMatches: readonly { readonly id: string; readonly user_id: string }[],
  nameOf: (id: string) => string,
): Promise<TeamDay> {
  const teamMoves = await loadTeamMoves(db, today, finishedMatches, nameOf);
  return { status: "open", categories: teamCategories(teamMoves), awards: computeAwards(teamMoves) };
}

/** Every answered move of the given matches of `day`, labelled for the team views. */
async function loadTeamMoves(
  db: AdminClient,
  day: string,
  matches: readonly { readonly id: string; readonly user_id: string }[],
  nameOf: (id: string) => string,
): Promise<TeamMove[]> {
  const ownerOf = new Map(matches.map((m) => [m.id, m.user_id]));
  const matchIds = [...ownerOf.keys()];
  if (matchIds.length === 0) return [];

  const [moveRows, categoryRows] = await Promise.all([
    db
      .from("moves")
      .select("match_id, slot, outcome, meters, share, answer_id, raw_answer, served_at, answered_at")
      .in("match_id", matchIds)
      .not("answered_at", "is", null),
    db.from("categories").select("slot, prompt").eq("day", day),
  ]);
  const moves = ensure(moveRows, "load team moves");
  const prompts = new Map(ensure(categoryRows, "load team categories").map((c) => [c.slot, c.prompt]));

  const answerIds = [...new Set(moves.map((m) => m.answer_id).filter((id): id is string => id !== null))];
  const labels = new Map<string, string>();
  if (answerIds.length > 0) {
    const rows = ensure(await db.from("category_answers").select("id, label").in("id", answerIds), "load team labels");
    for (const row of rows) labels.set(row.id, row.label);
  }

  const teamMoves: TeamMove[] = moves.flatMap((m) => {
    const playerId = ownerOf.get(m.match_id);
    if (!playerId || !m.outcome || !m.answered_at) return [];
    return [
      {
        playerId,
        name: nameOf(playerId),
        slot: m.slot,
        prompt: prompts.get(m.slot) ?? "",
        outcome: m.outcome,
        meters: m.meters,
        share: m.share,
        answerId: m.answer_id,
        answerLabel: m.answer_id ? (labels.get(m.answer_id) ?? null) : null,
        rawAnswer: m.raw_answer,
        responseMs: m.raw_answer === null ? null : Date.parse(m.answered_at) - Date.parse(m.served_at),
      },
    ];
  });

  return teamMoves;
}

export interface LeagueCard extends LeagueSummary {
  /** Null while the league is forming. */
  readonly position: number | null;
  readonly points: number;
  readonly leader: { readonly name: string; readonly points: number } | null;
  readonly round: number | null;
  readonly totalRounds: number | null;
}

export async function listMyLeagueCards(userId: string): Promise<LeagueCard[]> {
  const leagues = await listMyLeagues(userId);
  const details = await Promise.all(leagues.map((league) => getLeagueDetail(userId, league.id)));
  return leagues.map((league, index) => {
    const detail = details[index];
    const forming = league.status === "forming" || !detail;
    const position = detail ? detail.standings.findIndex((row) => row.playerId === userId) : -1;
    const leader = detail?.standings[0];
    return {
      ...league,
      position: forming || position < 0 ? null : position + 1,
      points: detail?.standings[position]?.points ?? 0,
      leader: forming || !leader ? null : { name: leader.name, points: leader.points },
      round: detail?.round ?? null,
      totalRounds: detail?.totalRounds ?? null,
    };
  });
}

export interface InvitePreview {
  readonly leagueId: string;
  readonly name: string;
  readonly ownerName: string;
  readonly memberCount: number;
  readonly status: LeagueRow["status"];
  readonly isMember: boolean;
  readonly full: boolean;
}

export async function getInvitePreview(userId: string, rawCode: string): Promise<InvitePreview | null> {
  const db = supabaseAdmin();
  const code = rawCode.trim().toUpperCase();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("code", code).maybeSingle(), "find league");
  if (!league) return null;

  const [ids, owner] = await Promise.all([
    memberIds(db, league.id),
    db.from("profiles").select("display_name").eq("id", league.owner_id).maybeSingle(),
  ]);
  return {
    leagueId: league.id,
    name: league.name,
    ownerName: ensureMaybe(owner, "load owner")?.display_name ?? "",
    memberCount: ids.length,
    status: league.status,
    isMember: ids.includes(userId),
    full: ids.length >= LEAGUE_MAX_PLAYERS,
  };
}

// ---------------------------------------------------------------------------------------------
// Past days. Only days before today: today's answers stay hidden until the day is over.

export interface HistoryDay {
  readonly day: string;
  readonly season: number;
  readonly round: number;
  /** The viewer's own fixture that day; null if they weren't scheduled (e.g. joined later). */
  readonly mine: {
    readonly opponentName: string;
    readonly my: Score | null;
    readonly their: Score | null;
    readonly result: Result;
  } | null;
}

export interface LeagueHistory {
  readonly league: LeagueRow;
  /** Newest first. */
  readonly days: readonly HistoryDay[];
}

export interface PastFixture {
  readonly id: string;
  readonly homeId: string;
  readonly awayId: string | null;
  readonly homeName: string;
  readonly awayName: string;
  /** null = did not play that day. */
  readonly home: Score | null;
  readonly away: Score | null;
  readonly homeResult: Result;
  readonly involvesMe: boolean;
}

export interface LeagueDayView {
  readonly league: LeagueRow;
  readonly viewerIsMember: boolean;
  readonly avatars: AvatarMap;
  readonly day: string;
  readonly season: number;
  readonly round: number;
  readonly previousDay: string | null;
  readonly nextDay: string | null;
  readonly fixtures: readonly PastFixture[];
  readonly reactions: FixtureReactions;
  readonly team: readonly TeamCategory[];
  readonly awards: Awards;
  readonly answers: readonly CategoryInsight[];
}

interface MemberContext {
  readonly db: AdminClient;
  readonly league: LeagueRow;
  readonly ids: readonly string[];
  readonly nameOf: (id: string | null) => string;
  readonly avatars: AvatarMap;
  readonly viewerIsMember: boolean;
}

/** The league, its members and a name lookup; null unless the viewer is a member (or an admin, if allowed). */
async function memberContext(userId: string, leagueId: string, asAdmin = false): Promise<MemberContext | null> {
  const db = supabaseAdmin();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("id", leagueId).maybeSingle(), "load league");
  if (!league) return null;
  const ids = await memberIds(db, leagueId);
  const viewerIsMember = ids.includes(userId);
  if (!viewerIsMember && !asAdmin) return null;
  const profiles = ensure(
    await db.from("profiles").select("id, display_name, avatar_url").in("id", ids),
    "load profiles",
  );
  const names = new Map(profiles.map((p) => [p.id, p.display_name]));
  const nameOf = (id: string | null): string =>
    id === null ? "Prosječni igrač dana" : (names.get(id) ?? "Bivši igrač");
  return { db, league, ids, nameOf, avatars: avatarMap(profiles), viewerIsMember };
}

export async function getLeagueHistory(userId: string, leagueId: string, asAdmin = false): Promise<LeagueHistory | null> {
  const ctx = await memberContext(userId, leagueId, asAdmin);
  if (!ctx) return null;
  const { db, league, ids, nameOf } = ctx;
  const today = gameDay();
  if (!league.season_start || league.season_start >= today) return { league, days: [] };

  const data = await loadWindow(db, league.id, ids, league.season_start, addDays(today, -1));
  const completed = completedFixtures(data.fixtures, data.matchBy, data.benchmarks, today);
  const roundOf = new Map(data.fixtures.map((f) => [f.day, f.round]));
  const start = league.season_start;

  const byDay = new Map<string, HistoryDay>();
  for (const day of new Set(completed.map((f) => f.day))) {
    byDay.set(day, { day, season: seasonWindow(start, day).number, round: roundOf.get(day) ?? 0, mine: null });
  }
  for (const fixture of completed) {
    const isHome = fixture.homeId === userId;
    if (!isHome && fixture.awayId !== userId) continue;
    const outcome = scoreFixture(fixture, league.absence_rule);
    const side = isHome ? outcome.home : outcome.away;
    const entry = byDay.get(fixture.day);
    if (!entry || !side) continue;
    byDay.set(fixture.day, {
      ...entry,
      mine: {
        opponentName: nameOf(isHome ? fixture.awayId : fixture.homeId),
        my: isHome ? fixture.home : fixture.away,
        their: isHome ? fixture.away : fixture.home,
        result: side.result,
      },
    });
  }
  return { league, days: [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day)) };
}

export async function getLeagueDay(
  userId: string,
  leagueId: string,
  day: string,
  asAdmin = false,
): Promise<LeagueDayView | null> {
  const ctx = await memberContext(userId, leagueId, asAdmin);
  if (!ctx) return null;
  const { db, league, ids, nameOf } = ctx;
  const today = gameDay();
  // Spoiler guard: never today or later, and nothing before the league started.
  if (!league.season_start || day < league.season_start || day >= today) return null;

  const [data, dayRows] = await Promise.all([
    loadWindow(db, league.id, ids, day, day),
    fetchAll(
      (lo, hi) => db.from("fixtures").select("day").eq("league_id", league.id).lt("day", today).order("day").range(lo, hi),
      "load fixture days",
    ),
  ]);
  if (data.fixtures.length === 0) return null;

  const fixtures: PastFixture[] = completedFixtures(data.fixtures, data.matchBy, data.benchmarks, today)
    .map((f) => ({
      id: f.id,
      homeId: f.homeId,
      awayId: f.awayId,
      homeName: nameOf(f.homeId),
      awayName: nameOf(f.awayId),
      home: f.home,
      away: f.away,
      homeResult: scoreFixture(f, league.absence_rule).home.result,
      involvesMe: f.homeId === userId || f.awayId === userId,
    }))
    .sort((a, b) => Number(b.involvesMe) - Number(a.involvesMe));

  const days = [...new Set(dayRows.map((r) => r.day))];
  const index = days.indexOf(day);

  // Every member's moves of that day, finished or abandoned.
  const dayMatches = [...data.matchBy.values()].filter((m) => m.day === day);
  const teamMoves = await loadTeamMoves(db, day, dayMatches, nameOf);

  return {
    league,
    viewerIsMember: ctx.viewerIsMember,
    avatars: ctx.avatars,
    day,
    season: seasonWindow(league.season_start, day).number,
    round: data.fixtures[0]?.round ?? 0,
    previousDay: index > 0 ? (days[index - 1] ?? null) : null,
    nextDay: index >= 0 && index < days.length - 1 ? (days[index + 1] ?? null) : null,
    fixtures,
    reactions: await loadReactions(
      db,
      fixtures.map((f) => f.id),
      userId,
      (id) => nameOf(id),
    ),
    team: teamCategories(teamMoves),
    awards: computeAwards(teamMoves),
    answers: await loadDayAnswers(
      db,
      day,
      new Map(
        teamMoves
          .filter((m) => m.playerId === userId && m.answerLabel !== null)
          .map((m) => [m.slot, m.answerLabel as string]),
      ),
    ),
  };
}
