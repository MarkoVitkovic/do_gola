export const LEAGUE_MIN_PLAYERS = 2;
/** 16 players = 30 rounds: one full double round-robin fits exactly in a 30-day season. */
export const LEAGUE_MAX_PLAYERS = 16;

export interface Pairing {
  readonly home: string;
  /** null = the player faces "prosječni igrač dana" (odd number of players). */
  readonly away: string | null;
}

export function seasonLength(playerCount: number): number {
  const slots = playerCount % 2 === 0 ? playerCount : playerCount + 1;
  return 2 * (slots - 1);
}

function normalize(a: string | null, b: string | null): Pairing {
  if (a === null && b === null) throw new Error("A pairing needs at least one player");
  if (a === null) return { home: b as string, away: null };
  return { home: a, away: b };
}

/**
 * Circle method: everyone meets everyone once per leg, the second leg mirrors home/away.
 * Returns one array of pairings per round (= per day).
 */
export function doubleRoundRobin(players: readonly string[]): Pairing[][] {
  if (new Set(players).size !== players.length) throw new Error("Duplicate players");
  if (players.length < 2) throw new Error("At least two players are required");

  const ring: (string | null)[] = [...players];
  if (ring.length % 2 === 1) ring.push(null);
  const size = ring.length;

  const firstLeg: Pairing[][] = [];
  for (let round = 0; round < size - 1; round += 1) {
    const pairings: Pairing[] = [];
    for (let i = 0; i < size / 2; i += 1) {
      const a = ring[i] ?? null;
      const b = ring[size - 1 - i] ?? null;
      // Alternate the fixed player's side so nobody is "home" every round.
      const swap = i === 0 && round % 2 === 1;
      pairings.push(swap ? normalize(b, a) : normalize(a, b));
    }
    firstLeg.push(pairings);

    const last = ring.pop();
    if (last === undefined) throw new Error("Ring rotation failed");
    ring.splice(1, 0, last);
  }

  const secondLeg = firstLeg.map((round) =>
    round.map((pairing) => (pairing.away === null ? pairing : { home: pairing.away, away: pairing.home })),
  );

  return [...firstLeg, ...secondLeg];
}

/** A league season: a fixed number of days, one round per day. */
export const SEASON_DAYS = 30;

const DAY_MS = 86_400_000;

function isoAddDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (ISO dates); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export interface SeasonWindow {
  readonly number: number;
  readonly start: string;
  readonly end: string;
}

/** The season containing `day`, counting 30-day seasons from the league's first day. */
export function seasonWindow(anchor: string, day: string): SeasonWindow {
  const offset = daysBetween(anchor, day);
  if (offset < 0) throw new Error("Day is before the league started");
  const index = Math.floor(offset / SEASON_DAYS);
  const start = isoAddDays(anchor, index * SEASON_DAYS);
  return { number: index + 1, start, end: isoAddDays(start, SEASON_DAYS - 1) };
}

export interface PlannedFixture {
  readonly day: string;
  readonly round: number;
  readonly home_id: string;
  readonly away_id: string | null;
}

/**
 * Fixtures for every day from `from` to `to` (inclusive, all inside one season): double
 * round-robin cycles back to back, cut off at `to`. `order` shuffles each new cycle.
 * Rounds are numbered by day within the season, so round 1 is the season's first day.
 */
export function planDays(
  players: readonly string[],
  from: string,
  to: string,
  seasonStart: string,
  order: (players: readonly string[]) => string[] = (p) => [...p],
): PlannedFixture[] {
  const days = daysBetween(from, to) + 1;
  const fixtures: PlannedFixture[] = [];
  let cycle: Pairing[][] = [];
  for (let i = 0; i < days; i += 1) {
    if (cycle.length === 0) cycle = doubleRoundRobin(order(players));
    const pairings = cycle.shift() ?? [];
    const day = isoAddDays(from, i);
    const round = daysBetween(seasonStart, day) + 1;
    for (const p of pairings) fixtures.push({ day, round, home_id: p.home, away_id: p.away });
  }
  return fixtures;
}
