import { describe, expect, it } from "vitest";
import { doubleRoundRobin, seasonLength } from "../lib/league/schedule";
import { buildStandings, scoreFixture } from "../lib/league/standings";
import { smoothedShare } from "../lib/game/rarity";

describe("doubleRoundRobin", () => {
  it.each([2, 3, 4, 6, 7, 16, 20])("everyone meets everyone twice with %i players", (count) => {
    const players = Array.from({ length: count }, (_, i) => `p${i}`);
    const rounds = doubleRoundRobin(players);
    expect(rounds).toHaveLength(seasonLength(count));

    const meetings = new Map<string, number>();
    for (const round of rounds) {
      const seen = new Set<string>();
      for (const { home, away } of round) {
        expect(seen.has(home)).toBe(false);
        seen.add(home);
        if (away) {
          expect(seen.has(away)).toBe(false);
          seen.add(away);
          const key = [home, away].sort().join("-");
          meetings.set(key, (meetings.get(key) ?? 0) + 1);
        }
      }
      expect(seen.size).toBe(count);
    }
    expect(meetings.size).toBe((count * (count - 1)) / 2);
    expect([...meetings.values()].every((n) => n === 2)).toBe(true);
  });

  it("plays a two-player league as home and away on two days", () => {
    expect(doubleRoundRobin(["a", "b"])).toEqual([[{ home: "a", away: "b" }], [{ home: "b", away: "a" }]]);
  });

  it("gives every player of a three-player league two days against the bot", () => {
    const rounds = doubleRoundRobin(["a", "b", "c"]);
    expect(rounds).toHaveLength(6);
    const botDays = new Map<string, number>();
    for (const round of rounds) for (const p of round) if (p.away === null) botDays.set(p.home, (botDays.get(p.home) ?? 0) + 1);
    expect([...botDays.values()]).toEqual([2, 2, 2]);
  });

  it("gives every player of an odd league the same number of bot days", () => {
    const rounds = doubleRoundRobin(["a", "b", "c", "d", "e"]);
    const botDays = new Map<string, number>();
    for (const round of rounds) for (const p of round) if (p.away === null) botDays.set(p.home, (botDays.get(p.home) ?? 0) + 1);
    expect([...botDays.values()]).toEqual([2, 2, 2, 2, 2]);
  });
});

describe("scoreFixture", () => {
  const win = { goalsFor: 2, goalsAgainst: 1 };
  const draw = { goalsFor: 1, goalsAgainst: 1 };

  it("decides by goal difference", () => {
    const outcome = scoreFixture({ homeId: "a", awayId: "b", home: win, away: draw }, "strict");
    expect(outcome.home.result).toBe("W");
    expect(outcome.away?.result).toBe("L");
  });

  it("equal goal difference is a draw", () => {
    const outcome = scoreFixture({ homeId: "a", awayId: "b", home: { goalsFor: 3, goalsAgainst: 2 }, away: win }, "strict");
    expect(outcome.home.result).toBe("D");
  });

  it("an absent player loses; strict rule books -3", () => {
    const strict = scoreFixture({ homeId: "a", awayId: "b", home: null, away: draw }, "strict");
    expect(strict.home).toEqual({ result: "L", goalDiff: -3, played: false });
    expect(strict.away?.result).toBe("W");

    const lenient = scoreFixture({ homeId: "a", awayId: "b", home: null, away: draw }, "lenient");
    expect(lenient.home.goalDiff).toBe(0);
  });

  it("the bot never appears in the table", () => {
    const rows = buildStandings(
      [{ id: "a", name: "Ana" }],
      [{ homeId: "a", awayId: null, home: win, away: draw }],
      "strict",
    );
    expect(rows).toEqual([{ playerId: "a", name: "Ana", played: 1, won: 1, drawn: 0, lost: 0, goalDiff: 1, points: 3 }]);
  });
});

describe("smoothedShare", () => {
  it("uses the prior for the first player and converges to real data", () => {
    expect(smoothedShare({ sameCount: 0, totalCount: 0, priorShare: 0.3 })).toBeCloseTo(0.3);
    expect(smoothedShare({ sameCount: 500, totalCount: 10_000, priorShare: 0.3 })).toBeCloseTo(0.0511, 3);
  });
});
