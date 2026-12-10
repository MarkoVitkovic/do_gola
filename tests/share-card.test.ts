import { describe, expect, it } from "vitest";
import { shareCardModel, siteHost } from "../lib/game/share-card";

const base = {
  day: "2026-12-10",
  name: "Testni Igrač",
  score: { goalsFor: 1, goalsAgainst: 1 },
  result: "D" as const,
  benchmark: { goalsFor: 1, goalsAgainst: 1 },
  betterThanPercent: 50,
  site: "example.org",
};

describe("shareCardModel", () => {
  it("splits the attacks by half", () => {
    const model = shareCardModel({
      ...base,
      moves: [
        { slot: 1, outcome: "gain", meters: 28 },
        { slot: 2, outcome: "goal", meters: 28 },
        { slot: 3, outcome: "miss", meters: 0 },
        { slot: 4, outcome: "conceded", meters: 0 },
        { slot: 5, outcome: "gain", meters: 10 },
        { slot: 6, outcome: "gain", meters: 10 },
        { slot: 7, outcome: "gain", meters: 10 },
        { slot: 8, outcome: "gain", meters: 10 },
      ],
    });
    expect(model.goals).toBe(1);
    expect(model.halves.map((h) => h.half)).toEqual([1, 2]);
    expect(model.halves[0]?.attacks.map((a) => a.end)).toEqual(["goal", "miss"]);
    expect(model.halves[0]?.attacks[1]?.counter?.result).toBe("conceded");
    expect(model.halves[1]?.attacks.map((a) => a.end)).toEqual(["whistle"]);
  });

  it("shortens long names", () => {
    const model = shareCardModel({ ...base, name: "Netko S Jako Jako Dugim Imenom", moves: [] });
    expect(model.name.length).toBeLessThanOrEqual(22);
    expect(model.name.endsWith("…")).toBe(true);
  });
});

describe("siteHost", () => {
  it("keeps only the host", () => {
    expect(siteHost("https://www.example.org/igra")).toBe("example.org");
    expect(siteHost("not a url")).toBe("not a url");
  });
});
