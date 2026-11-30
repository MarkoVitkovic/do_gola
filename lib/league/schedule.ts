export const LEAGUE_MIN_PLAYERS = 6;
export const LEAGUE_MAX_PLAYERS = 20;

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
