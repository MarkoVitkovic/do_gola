import { describe, expect, it } from "vitest";
import { buildPlayerStats, type StatsMove } from "../lib/player-stats";

const move = (over: Partial<StatsMove>): StatsMove => ({
  matchId: "m1",
  slot: 1,
  prompt: "Planet",
  label: null,
  rawAnswer: null,
  share: null,
  meters: 0,
  responseMs: null,
  ...over,
});

describe("buildPlayerStats", () => {
  const matches = [
    { id: "m1", day: "2026-12-01", goalsFor: 2, goalsAgainst: 0 },
    { id: "m2", day: "2026-12-02", goalsFor: 0, goalsAgainst: 1 },
  ];
  const bench = new Map([
    ["2026-12-01", { goalsFor: 1, goalsAgainst: 1 }],
    ["2026-12-02", { goalsFor: 1, goalsAgainst: 1 }],
  ]);
  const moves = [
    move({ slot: 1, label: "Mars", rawAnswer: "mars", share: 0.4, meters: 12, responseMs: 3000 }),
    move({ slot: 2, label: "Neptun", rawAnswer: "neptun", share: 0.005, meters: 55, responseMs: 8000 }),
    move({ slot: 5, rawAnswer: "pluton", matchId: "m2" }),
    move({ slot: 9, matchId: "m2" }),
    move({ slot: 6, label: "Venera", rawAnswer: "venera", share: 0.3, meters: 0, matchId: "m2" }),
  ];
  const stats = buildPlayerStats(matches, moves, bench);

  it("scores matches against the daily average player", () => {
    expect(stats.totals).toMatchObject({ played: 2, won: 1, lost: 1, drawn: 0, points: 3, goalsFor: 2, goalsAgainst: 1 });
    expect(stats.history.map((h) => h.day)).toEqual(["2026-12-02", "2026-12-01"]);
    expect(stats.bestWin?.day).toBe("2026-12-01");
  });

  it("splits answers into correct, wrong and timeouts", () => {
    expect(stats.answers).toMatchObject({ total: 5, correct: 3, wrong: 1, timeouts: 1, counterStops: 1 });
    expect(stats.answers.avgMeters).toBe(33.5);
    expect(stats.answers.metersPerMatch).toBe(33.5);
    expect(stats.answers.fastShare).toBe(0.5);
  });

  it("lists the rarest hits first and counts tiers", () => {
    expect(stats.rarest[0]?.label).toBe("Neptun");
    expect(stats.tiers.find((t) => t.label === "Kratki pas")?.count).toBe(2);
    expect(stats.tiers.find((t) => t.label === "Solo prodor")?.count).toBe(1);
  });

  it("breaks accuracy down by part of the match", () => {
    expect(stats.parts).toEqual([
      { part: "first", answered: 2, correct: 2 },
      { part: "second", answered: 2, correct: 1 },
      { part: "stoppage", answered: 1, correct: 0 },
    ]);
  });

  it("handles a player with no matches", () => {
    const empty = buildPlayerStats([], [], new Map());
    expect(empty.totals.played).toBe(0);
    expect(empty.answers.avgMeters).toBeNull();
    expect(empty.bestWin).toBeNull();
  });
});
