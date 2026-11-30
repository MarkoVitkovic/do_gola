import { compareScores, goalDiff, POINTS, type Result, type Score } from "../game/result";

export type AbsenceRule = "strict" | "lenient";

/** Goal difference booked for a player who didn't play the day. */
const ABSENCE_GOAL_DIFF: Readonly<Record<AbsenceRule, number>> = { strict: -3, lenient: 0 };

export interface CompletedFixture {
  readonly homeId: string;
  /** null = "prosječni igrač dana". */
  readonly awayId: string | null;
  /** null = the player did not play that day. */
  readonly home: Score | null;
  /** For a bot fixture this is the day's benchmark and is never null. */
  readonly away: Score | null;
}

export interface SideResult {
  readonly result: Result;
  readonly goalDiff: number;
  readonly played: boolean;
}

export interface FixtureOutcome {
  readonly home: SideResult;
  /** null for bot fixtures: the bot is not in the table. */
  readonly away: SideResult | null;
}

export interface StandingRow {
  readonly playerId: string;
  readonly name: string;
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  readonly goalDiff: number;
  readonly points: number;
}

export function scoreFixture(fixture: CompletedFixture, rule: AbsenceRule): FixtureOutcome {
  const absentDiff = ABSENCE_GOAL_DIFF[rule];
  const { home, away } = fixture;
  const isBot = fixture.awayId === null;

  let homeResult: Result;
  let awayResult: Result;
  if (home && away) {
    homeResult = compareScores(home, away);
    awayResult = homeResult === "W" ? "L" : homeResult === "L" ? "W" : "D";
  } else if (home) {
    homeResult = "W";
    awayResult = "L";
  } else if (away) {
    // Absent against the bot is still a loss: the bot always "plays".
    homeResult = "L";
    awayResult = "W";
  } else {
    homeResult = "L";
    awayResult = "L";
  }

  return {
    home: { result: homeResult, goalDiff: home ? goalDiff(home) : absentDiff, played: home !== null },
    away: isBot ? null : { result: awayResult, goalDiff: away ? goalDiff(away) : absentDiff, played: away !== null },
  };
}

export function buildStandings(
  members: readonly { readonly id: string; readonly name: string }[],
  fixtures: readonly CompletedFixture[],
  rule: AbsenceRule,
): StandingRow[] {
  const rows = new Map(
    members.map((m) => [m.id, { playerId: m.id, name: m.name, played: 0, won: 0, drawn: 0, lost: 0, goalDiff: 0, points: 0 }]),
  );

  const book = (playerId: string, side: SideResult): void => {
    const row = rows.get(playerId);
    if (!row) return;
    row.played += 1;
    row.goalDiff += side.goalDiff;
    row.points += POINTS[side.result];
    if (side.result === "W") row.won += 1;
    else if (side.result === "D") row.drawn += 1;
    else row.lost += 1;
  };

  for (const fixture of fixtures) {
    const outcome = scoreFixture(fixture, rule);
    book(fixture.homeId, outcome.home);
    if (fixture.awayId && outcome.away) book(fixture.awayId, outcome.away);
  }

  return [...rows.values()].sort(
    (a, b) =>
      b.points - a.points || b.goalDiff - a.goalDiff || b.won - a.won || a.name.localeCompare(b.name, "hr"),
  );
}
