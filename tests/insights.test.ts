import { describe, expect, it } from "vitest";
import { buildAnswerStats, buildHistogram, clampGoalDiff, standingAmong } from "../lib/game/insights";
import { plural } from "../lib/plural";

describe("plural", () => {
  it.each([
    [1, "1 bod"],
    [2, "2 boda"],
    [4, "4 boda"],
    [5, "5 bodova"],
    [11, "11 bodova"],
    [12, "12 bodova"],
    [21, "21 bod"],
    [22, "22 boda"],
    [0, "0 bodova"],
  ])("%i", (count, expected) => {
    expect(plural(count, "bod", "boda", "bodova")).toBe(expected);
  });
});

describe("buildHistogram", () => {
  it("has a bucket for every goal difference from -4 to +4", () => {
    const buckets = buildHistogram([]);
    expect(buckets.map((b) => b.goalDiff)).toEqual([-4, -3, -2, -1, 0, 1, 2, 3, 4]);
    expect(buckets.every((b) => b.players === 0)).toBe(true);
  });

  it("folds extreme differences into the edge buckets", () => {
    const buckets = buildHistogram([
      { goalDiff: -7, players: 2 },
      { goalDiff: -4, players: 1 },
      { goalDiff: 6, players: 3 },
      { goalDiff: 0, players: 5 },
    ]);
    expect(buckets[0]).toMatchObject({ goalDiff: -4, players: 3, label: "≤−4" });
    expect(buckets[8]).toMatchObject({ goalDiff: 4, players: 3, label: "≥+4" });
    expect(buckets[4]).toMatchObject({ goalDiff: 0, players: 5, label: "0" });
  });

  it("labels with signs", () => {
    expect(buildHistogram([]).map((b) => b.label)).toEqual(["≤−4", "−3", "−2", "−1", "0", "+1", "+2", "+3", "≥+4"]);
  });
});

describe("clampGoalDiff", () => {
  it("clamps to the histogram range", () => {
    expect(clampGoalDiff(-9)).toBe(-4);
    expect(clampGoalDiff(2)).toBe(2);
    expect(clampGoalDiff(5)).toBe(4);
  });
});

describe("standingAmong", () => {
  it("has no percentage when the viewer is the only finished player", () => {
    const s = standingAmong([{ goalDiff: -2, players: 1 }], -2);
    expect(s).toEqual({ players: 1, behind: 0, level: 0, ahead: 0, betterThanPercent: null });
  });

  it("excludes the viewer from the comparison", () => {
    // Viewer at +1; others: 2 worse, 1 level, 1 better.
    const s = standingAmong(
      [
        { goalDiff: -1, players: 2 },
        { goalDiff: 1, players: 2 },
        { goalDiff: 3, players: 1 },
      ],
      1,
    );
    expect(s).toMatchObject({ players: 5, behind: 2, level: 1, ahead: 1, betterThanPercent: 50 });
  });

  it("is 100 % when everybody else is worse", () => {
    const s = standingAmong(
      [
        { goalDiff: 2, players: 1 },
        { goalDiff: 0, players: 3 },
      ],
      2,
    );
    expect(s.betterThanPercent).toBe(100);
  });
});

describe("buildAnswerStats", () => {
  const candidates = [
    { id: "a", label: "Alpha", priorShare: 0.5 },
    { id: "b", label: "Beta", priorShare: 0.05 },
    { id: "c", label: "Gamma", priorShare: null },
  ];

  it("sorts by players, then prior, and marks the viewer's answer", () => {
    const { totalCorrect, answers } = buildAnswerStats(candidates, new Map([["b", 3], ["a", 1]]), "Beta");
    expect(totalCorrect).toBe(4);
    expect(answers.map((a) => a.label)).toEqual(["Beta", "Alpha", "Gamma"]);
    expect(answers[0]).toMatchObject({ players: 3, percent: 75, mine: true });
    expect(answers.filter((a) => a.mine)).toHaveLength(1);
  });

  it("uses the prior before anyone has answered", () => {
    const { totalCorrect, answers } = buildAnswerStats(candidates, new Map(), null);
    expect(totalCorrect).toBe(0);
    expect(answers.map((a) => a.label)).toEqual(["Alpha", "Gamma", "Beta"]);
    // Prior 0.5 -> common answer, 10 m; prior 0.05 -> 28 m.
    expect(answers[0]?.meters).toBe(10);
    expect(answers[2]?.meters).toBe(28);
    expect(answers.every((a) => a.percent === 0)).toBe(true);
  });

  it("ignores counts for answers of other categories", () => {
    const { totalCorrect } = buildAnswerStats(candidates, new Map([["zzz", 10]]), null);
    expect(totalCorrect).toBe(0);
  });
});
