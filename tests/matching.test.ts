import { describe, expect, it } from "vitest";
import { editDistance, matchAnswer, normalizeAnswer, resolveAnswer } from "../lib/game/matching";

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

describe("resolveAnswer", () => {
  it("lists every answer sharing an ambiguous surname", () => {
    const result = resolveAnswer("Kovač", candidates);
    expect(result.kind).toBe("ambiguous");
    expect(result.kind === "ambiguous" ? [...result.ids].sort() : []).toEqual(["kovac-niko", "kovac-robert"]);
  });

  it("resolves a picked full name from the ambiguous list", () => {
    expect(resolveAnswer("Niko Kovač", candidates)).toEqual({ kind: "match", id: "kovac-niko", partial: false });
  });

  it("flags a surname-only match as partial", () => {
    expect(resolveAnswer("Šuker", candidates)).toEqual({ kind: "match", id: "suker", partial: true });
    expect(resolveAnswer("Sukker", candidates)).toEqual({ kind: "match", id: "suker", partial: true });
    // "modric" is a listed alias, so it is a deliberate full match.
    expect(resolveAnswer("Modrić", candidates)).toEqual({ kind: "match", id: "modric", partial: false });
  });

  it("reports nothing for a wrong answer", () => {
    expect(resolveAnswer("Nepostojeći", candidates)).toEqual({ kind: "none" });
  });
});

describe("resolveAnswer word order", () => {
  it("asks to confirm a reversed full name", () => {
    expect(resolveAnswer("Modrić Luka", candidates)).toEqual({ kind: "match", id: "modric", partial: true });
    expect(resolveAnswer("Kovač Niko", candidates)).toEqual({ kind: "match", id: "kovac-niko", partial: true });
  });

  it("tolerates a typo in a reversed full name", () => {
    expect(resolveAnswer("Sukker Davor", candidates)).toEqual({ kind: "match", id: "suker", partial: true });
  });

  it("keeps the exact full name a direct match", () => {
    expect(resolveAnswer("Davor Šuker", candidates)).toEqual({ kind: "match", id: "suker", partial: false });
  });
});
