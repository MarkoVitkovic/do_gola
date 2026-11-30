import "server-only";
import { addDays, gameDay } from "../day";
import { AppError, ensure, ensureMaybe, ensureOk } from "../errors";
import { finishWithTimeouts, type Half, type MatchState } from "../game/engine";
import { compareScores, type Result, type Score } from "../game/result";
import { type AdminClient, supabaseAdmin } from "../supabase/admin";
import type { AbsenceRuleEnum, LeagueRow, MatchRow } from "../supabase/database.types";
import { doubleRoundRobin, LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS, seasonLength } from "./schedule";
import { buildStandings, type CompletedFixture, type StandingRow } from "./standings";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const UNIQUE_VIOLATION = "23505";

export interface LeagueSummary {
  readonly id: string;
  readonly name: string;
  readonly status: LeagueRow["status"];
  readonly memberCount: number;
}

export interface TodayFixture {
  readonly homeName: string;
  readonly awayName: string;
  readonly involvesMe: boolean;
  /** null until both sides have finished today's match. */
  readonly score: { readonly home: Score; readonly away: Score; readonly homeResult: Result } | null;
}

export interface LeagueDetail {
  readonly league: LeagueRow;
  readonly isOwner: boolean;
  readonly members: readonly { readonly id: string; readonly name: string }[];
  readonly standings: readonly StandingRow[];
  readonly today: readonly TodayFixture[];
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

export async function getLeagueDetail(userId: string, leagueId: string): Promise<LeagueDetail | null> {
  const db = supabaseAdmin();
  const league = ensureMaybe(await db.from("leagues").select("*").eq("id", leagueId).maybeSingle(), "load league");
  if (!league) return null;

  const ids = await memberIds(db, leagueId);
  if (!ids.includes(userId)) return null;

  const profiles = ensure(await db.from("profiles").select("id, display_name").in("id", ids), "load profiles");
  const members = profiles
    .map((p) => ({ id: p.id, name: p.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "hr"));
  const nameOf = (id: string | null): string =>
    id === null ? "Prosječni igrač dana" : (members.find((m) => m.id === id)?.name ?? "Bivši igrač");

  const base = { league, isOwner: league.owner_id === userId, members };
  if (!league.season_start || !league.season_end) {
    return { ...base, standings: buildStandings(members, [], league.absence_rule), today: [], round: null, totalRounds: null };
  }

  const today = gameDay();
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

  const completed: CompletedFixture[] = fixtures
    .filter((f) => f.day < today)
    .map((f) => {
      const home = matchBy.get(`${f.home_id}|${f.day}`);
      const away = f.away_id ? matchBy.get(`${f.away_id}|${f.day}`) : undefined;
      return {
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
    .map((f) => {
      const home = finishedToday(f.home_id);
      const away = f.away_id === null ? (benchmarks.get(today) ?? null) : finishedToday(f.away_id);
      return {
        homeName: nameOf(f.home_id),
        awayName: nameOf(f.away_id),
        involvesMe: f.home_id === userId || f.away_id === userId,
        score: home && away ? { home, away, homeResult: compareScores(home, away) } : null,
      };
    })
    .sort((a, b) => Number(b.involvesMe) - Number(a.involvesMe));

  const totalRounds = seasonLength(ids.length);
  const roundToday = fixtures.find((f) => f.day === today)?.round ?? null;

  return {
    ...base,
    standings: buildStandings(members, completed, league.absence_rule),
    today: todayFixtures,
    round: roundToday,
    totalRounds,
  };
}
