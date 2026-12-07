import { describe, expect, it } from "vitest";
import {
  computeAwards,
  positionChanges,
  recentForm,
  streakFromDays,
  streakInfo,
  type TeamMove,
  teamCategories,
} from "../lib/league/insights";
import type { StandingRow } from "../lib/league/standings";

function row(playerId: string): StandingRow {
  return { playerId, name: playerId, played: 0, won: 0, drawn: 0, lost: 0, goalDiff: 0, points: 0 };
}

describe("positionChanges", () => {
  it("reports movement up as positive and down as negative", () => {
    const changes = positionChanges([row("b"), row("a"), row("c")], [row("a"), row("b"), row("c")]);
    expect(changes.get("b")).toBe(1);
    expect(changes.get("a")).toBe(-1);
    expect(changes.get("c")).toBe(0);
  });

  it("treats unknown players as unmoved", () => {
    expect(positionChanges([row("x")], []).get("x")).toBe(0);
  });
});

describe("recentForm", () => {
  const win = { goalsFor: 2, goalsAgainst: 0 };
  const loss = { goalsFor: 0, goalsAgainst: 1 };

  it("lists results oldest first for both sides, keeping the last five", () => {
    const fixtures = Array.from({ length: 6 }, (_, i) => ({
      day: `2026-11-0${i + 1}`,
      homeId: "a",
      awayId: "b",
      home: i % 2 === 0 ? win : loss,
      away: i % 2 === 0 ? loss : win,
    }));
    const form = recentForm([...fixtures].reverse(), "strict");
    expect(form.get("a")).toEqual(["L", "W", "L", "W", "L"]);
    expect(form.get("b")).toEqual(["W", "L", "W", "L", "W"]);
  });

  it("does not record the bot", () => {
    const form = recentForm([{ day: "2026-11-01", homeId: "a", awayId: null, home: win, away: loss }], "strict");
    expect([...form.keys()]).toEqual(["a"]);
  });
});

describe("streakFromDays", () => {
  it("counts back from today", () => {
    expect(streakFromDays(new Set(["2026-11-30", "2026-11-29"]), "2026-11-30")).toBe(2);
  });

  it("keeps yesterday's streak alive until midnight", () => {
    expect(streakFromDays(new Set(["2026-11-29", "2026-11-28"]), "2026-11-30")).toBe(2);
  });

  it("forgives one missed day without counting it", () => {
    expect(streakFromDays(new Set(["2026-11-30", "2026-11-29", "2026-11-27"]), "2026-11-30")).toBe(3);
  });

  it("ends after two missed days in a row", () => {
    expect(streakFromDays(new Set(["2026-11-30", "2026-11-27"]), "2026-11-30")).toBe(1);
    expect(streakFromDays(new Set(["2026-11-27"]), "2026-11-30")).toBe(0);
  });

  it("forgives at most one day in any seven", () => {
    // Misses on 11-28 and 11-25 are three days apart: only the newer one is forgiven.
    const days = new Set(["2026-11-30", "2026-11-29", "2026-11-27", "2026-11-26", "2026-11-24"]);
    expect(streakFromDays(days, "2026-11-30")).toBe(4);
    // Seven days apart: both are forgiven.
    const spaced = new Set(["2026-11-30", "2026-11-29", "2026-11-27", "2026-11-26", "2026-11-25", "2026-11-24", "2026-11-23", "2026-11-22", "2026-11-20"]);
    expect(streakFromDays(spaced, "2026-11-30")).toBe(9);
  });
});

describe("streakInfo", () => {
  it("protects today when the shield is ready", () => {
    const info = streakInfo(new Set(["2026-11-29", "2026-11-28"]), "2026-11-30");
    expect(info).toMatchObject({ count: 2, protectedToday: true, shieldReadyOn: null });
  });

  it("keeps a streak alive through a missed yesterday, then warns", () => {
    const info = streakInfo(new Set(["2026-11-28", "2026-11-27"]), "2026-11-30");
    expect(info.count).toBe(2);
    expect(info.shielded).toEqual(["2026-11-29"]);
    expect(info.protectedToday).toBe(false);
    expect(info.shieldReadyOn).toBe("2026-12-06");
  });

  it("is empty without a streak", () => {
    expect(streakInfo(new Set(), "2026-11-30")).toEqual({ count: 0, shielded: [], protectedToday: false, shieldReadyOn: null });
  });
});

function move(partial: Partial<TeamMove> & Pick<TeamMove, "playerId" | "slot">): TeamMove {
  return {
    name: partial.playerId.toUpperCase(),
    prompt: `Kategorija ${partial.slot}`,
    outcome: "gain",
    meters: 5,
    share: null,
    answerId: null,
    answerLabel: null,
    rawAnswer: null,
    responseMs: 5000,
    ...partial,
  };
}

const correct = (playerId: string, slot: number, answerId: string, share: number, responseMs = 5000) =>
  move({ playerId, slot, answerId, answerLabel: answerId.toUpperCase(), share, rawAnswer: answerId, responseMs });

describe("computeAwards", () => {
  it("is empty without moves", () => {
    expect(computeAwards([])).toEqual({ masterstroke: null, sameMind: [], fastest: null, woodenLeg: null });
  });

  it("picks the rarest answer, shared answers, the fastest answer and the most misses", () => {
    const moves = [
      correct("a", 1, "x", 0.4, 9000),
      correct("b", 1, "x", 0.4, 3000),
      correct("c", 2, "y", 0.004, 12000),
      correct("a", 3, "z", 0.2, 1700),
      move({ playerId: "c", slot: 3, outcome: "miss", rawAnswer: "nope" }),
      move({ playerId: "c", slot: 4, outcome: "conceded", responseMs: null }),
      move({ playerId: "b", slot: 2, outcome: "miss" }),
    ];
    const awards = computeAwards(moves);

    expect(awards.masterstroke).toMatchObject({ name: "C", label: "Y", meters: 50 });
    expect(awards.sameMind).toEqual([{ names: ["A", "B"], label: "X", prompt: "Kategorija 1" }]);
    expect(awards.fastest).toMatchObject({ name: "A", label: "Z", seconds: 1.7 });
    expect(awards.woodenLeg).toEqual({ names: ["C"], misses: 2 });
  });

  it("lists every player tied on misses", () => {
    const awards = computeAwards([
      move({ playerId: "a", slot: 1, outcome: "miss" }),
      move({ playerId: "b", slot: 1, outcome: "miss" }),
    ]);
    expect(awards.woodenLeg).toEqual({ names: ["A", "B"], misses: 1 });
  });

  it("does not count a stopped counter as a miss", () => {
    const awards = computeAwards([correct("a", 2, "q", 0.5)].map((m) => ({ ...m, outcome: "counter_stopped" as const })));
    expect(awards.woodenLeg).toBeNull();
  });
});

describe("teamCategories", () => {
  it("groups by slot with correct and rarer answers first", () => {
    const categories = teamCategories([
      move({ playerId: "a", slot: 2, outcome: "miss", rawAnswer: "?" }),
      correct("b", 2, "common", 0.5),
      correct("c", 2, "rare", 0.02),
      correct("a", 1, "k", 0.3),
    ]);
    expect(categories.map((c) => c.slot)).toEqual([1, 2]);
    expect(categories[1]?.answers.map((a) => a.playerId)).toEqual(["c", "b", "a"]);
  });
});
