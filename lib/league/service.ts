import "server-only";
import { addDays, gameDay } from "../day";
import { AppError, ensure, ensureMaybe, ensureOk } from "../errors";
import { finishWithTimeouts, type Half, type MatchState } from "../game/engine";
import { compareScores, type Result, type Score } from "../game/result";
import { type AdminClient, supabaseAdmin } from "../supabase/admin";
import type { AbsenceRuleEnum, LeagueRow, MatchRow } from "../supabase/database.types";
import { doubleRoundRobin, LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS, seasonLength } from "./schedule";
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
import { buildStandings, type StandingRow } from "./standings";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const UNIQUE_VIOLATION = "23505";

export interface LeagueSummary {
  readonly id: string;
  readonly name: string;
  readonly status: LeagueRow["status"];
  readonly memberCount: number;
}

export interface TodayFixture {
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

export interface LeagueDetail {
  readonly league: LeagueRow;
  readonly isOwner: boolean;
  readonly ownerName: string;
  readonly members: readonly { readonly id: string; readonly name: string }[];
  readonly standings: readonly StandingRow[];
  readonly table: readonly TableRow[];
  readonly today: readonly TodayFixture[];
  readonly todayStatus: TodayStatus;
  readonly teamDay: TeamDay;
  readonly round: number | null;
  readonly totalRounds: number | null;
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

export async function joinLeague(userId: string, rawCode: string): Promise<string> {
  const db = supabaseAdmin();
  const code = rawCode.trim().toUpperCase();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("code", code).maybeSingle(), "find league");
  if (!league) throw new AppError("not_found", "Liga s tim kodom ne postoji.");

  const members = await memberIds(db, league.id);
  if (members.includes(userId)) return league.id;
  if (league.status !== "forming") {
    throw new AppError("closed", "Sezona je već počela. Pridružit ćeš se kad krene sljedeća.");
  }
  if (members.length >= LEAGUE_MAX_PLAYERS) throw new AppError("full", "Liga je popunjena.");

  ensureOk(await db.from("league_members").insert({ league_id: league.id, user_id: userId }), "join league");
  return league.id;
}

export async function startSeason(userId: string, leagueId: string): Promise<void> {
  const db = supabaseAdmin();
  const league = ensure(await db.from("leagues").select("*").eq("id", leagueId).single(), "load league");
  if (league.owner_id !== userId) throw new AppError("forbidden", "Sezonu može pokrenuti samo vlasnik lige.");
  if (league.status !== "forming") throw new AppError("started", "Sezona je već pokrenuta.");

  const players = await memberIds(db, leagueId);
  if (players.length < LEAGUE_MIN_PLAYERS) {
    throw new AppError("too_few", `Za početak sezone treba barem ${LEAGUE_MIN_PLAYERS} igrača.`);
  }

  const rounds = doubleRoundRobin(shuffle(players));
  const start = addDays(gameDay(), 1);
  const end = addDays(start, seasonLength(players.length) - 1);

  // Claim the league first so two parallel clicks can't create two schedules.
  const claimed = ensure(
    await db
      .from("leagues")
      .update({ status: "active", season_start: start, season_end: end })
      .eq("id", leagueId)
      .eq("status", "forming")
      .select("id"),
    "start season",
  );
  if (claimed.length === 0) throw new AppError("started", "Sezona je već pokrenuta.");

  const fixtures = rounds.flatMap((pairings, index) =>
    pairings.map((p) => ({ league_id: leagueId, day: addDays(start, index), round: index + 1, home_id: p.home, away_id: p.away })),
  );
  const { error } = await db.from("fixtures").insert(fixtures);
  if (error) {
    await db.from("leagues").update({ status: "forming", season_start: null, season_end: null }).eq("id", leagueId);
    throw new Error(`insert fixtures: ${error.message}`);
  }
}

/** How far back streaks are counted. */
const STREAK_LOOKBACK_DAYS = 400;

export async function getLeagueDetail(userId: string, leagueId: string): Promise<LeagueDetail | null> {
  const db = supabaseAdmin();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("id", leagueId).maybeSingle(), "load league");
  if (!league) return null;

  const ids = await memberIds(db, leagueId);
  if (!ids.includes(userId)) return null;

  const today = gameDay();
  const [profileRows, recentRows] = await Promise.all([
    db.from("profiles").select("id, display_name").in("id", ids),
    db
      .from("matches")
      .select("id, user_id, day")
      .in("user_id", ids)
      .eq("status", "finished")
      .gte("day", addDays(today, -STREAK_LOOKBACK_DAYS))
      .lte("day", today),
  ]);
  const members = ensure(profileRows, "load profiles")
    .map((p) => ({ id: p.id, name: p.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "hr"));
  const nameOf = (id: string | null): string =>
    id === null ? "Prosječni igrač dana" : (members.find((m) => m.id === id)?.name ?? "Bivši igrač");

  const recent = ensure(recentRows, "load recent matches");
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
    isOwner: league.owner_id === userId,
    ownerName: nameOf(league.owner_id),
    members,
    todayStatus,
    teamDay,
  };

  if (!league.season_start || !league.season_end) {
    const standings = buildStandings(members, [], league.absence_rule);
    return {
      ...base,
      standings,
      table: decorate(standings, new Map(), new Map()),
      today: [],
      round: null,
      totalRounds: null,
    };
  }

  const lastDay = today < league.season_end ? today : league.season_end;

  const [fixtureRows, matchRows, benchRows] = await Promise.all([
    db.from("fixtures").select("*").eq("league_id", leagueId).lte("day", lastDay),
    db.from("matches").select("*").in("user_id", ids).gte("day", league.season_start).lte("day", lastDay),
    db.rpc("day_benchmarks", { p_from: league.season_start, p_to: lastDay }),
  ]);
  const fixtures = ensure(fixtureRows, "load fixtures");
  const matches = ensure(matchRows, "load matches");
  const benchmarks = new Map(
    ensure(benchRows, "load benchmarks").map((b) => [b.day, { goalsFor: b.goals_for, goalsAgainst: b.goals_against }]),
  );
  const matchBy = new Map(matches.map((m) => [`${m.user_id}|${m.day}`, m]));

  const completed: DatedFixture[] = fixtures
    .filter((f) => f.day < today)
    .map((f) => {
      const home = matchBy.get(`${f.home_id}|${f.day}`);
      const away = f.away_id ? matchBy.get(`${f.away_id}|${f.day}`) : undefined;
      return {
        day: f.day,
        homeId: f.home_id,
        awayId: f.away_id,
        home: home ? scoreOf(home) : null,
        away: f.away_id === null ? (benchmarks.get(f.day) ?? { goalsFor: 0, goalsAgainst: 0 }) : away ? scoreOf(away) : null,
      };
    });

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
    round: fixtures.find((f) => f.day === today)?.round ?? null,
    totalRounds: seasonLength(ids.length),
  };
}

async function loadTeamDay(
  db: AdminClient,
  today: string,
  finishedMatches: readonly { readonly id: string; readonly user_id: string }[],
  nameOf: (id: string) => string,
): Promise<TeamDay> {
  const ownerOf = new Map(finishedMatches.map((m) => [m.id, m.user_id]));
  const matchIds = [...ownerOf.keys()];

  const [moveRows, categoryRows] = await Promise.all([
    db
      .from("moves")
      .select("match_id, slot, outcome, meters, share, answer_id, raw_answer, served_at, answered_at")
      .in("match_id", matchIds)
      .not("answered_at", "is", null),
    db.from("categories").select("slot, prompt").eq("day", today),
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

  return { status: "open", categories: teamCategories(teamMoves), awards: computeAwards(teamMoves) };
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
