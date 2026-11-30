import { describe, expect, it } from "vitest";
import { editDistance, matchAnswer, normalizeAnswer } from "../lib/game/matching";

const candidates = [
  { id: "modric", keys: ["luka modric", "modric"] },
  { id: "kovacic", keys: ["mateo kovacic"] },
  { id: "kovac-niko", keys: ["niko kovac"] },
  { id: "kovac-robert", keys: ["robert kovac"] },
  { id: "suker", keys: ["davor suker"] },
  { id: "kane", keys: ["harry kane"] },
];

describe("normalizeAnswer", () => {
  it("strips diacritics, đ and punctuation", () => {
    expect(normalizeAnswer("  Luka   MODRIĆ! ")).toBe("luka modric");
    expect(normalizeAnswer("Đurđević")).toBe("durdevic");
    expect(normalizeAnswer("Ødegaard")).toBe("odegaard");
    expect(normalizeAnswer("Müller-Wohlfahrt")).toBe("muller wohlfahrt");
  });
});

describe("editDistance", () => {
  it("counts transpositions as one edit", () => {
    expect(editDistance("modric", "mordic", 2)).toBe(1);
    expect(editDistance("abc", "abcdef", 1)).toBe(2);
  });
});

describe("matchAnswer", () => {
  it("matches exact and alias forms", () => {
    expect(matchAnswer("Luka Modrić", candidates)).toBe("modric");
    expect(matchAnswer("modric", candidates)).toBe("modric");
  });

  it("accepts an unambiguous surname", () => {
    expect(matchAnswer("Šuker", candidates)).toBe("suker");
    expect(matchAnswer("Kovačić", candidates)).toBe("kovacic");
  });

  it("rejects an ambiguous surname", () => {
    expect(matchAnswer("Kovač", candidates)).toBeNull();
  });

  it("tolerates small typos on longer names", () => {
    expect(matchAnswer("Luka Modirc", candidates)).toBe("modric");
    expect(matchAnswer("Davor Sukker", candidates)).toBe("suker");
  });

  it("requires short names to be exact", () => {
    expect(matchAnswer("Kahn", candidates)).toBeNull();
    expect(matchAnswer("Kane", candidates)).toBe("kane");
  });

  it("rejects empty and unknown answers", () => {
    expect(matchAnswer("  ", candidates)).toBeNull();
    expect(matchAnswer("Messi", candidates)).toBeNull();
  });
});
