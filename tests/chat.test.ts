import { describe, expect, it } from "vitest";
import { cleanMessage, isReaction, MESSAGE_MAX, summarizeReactions } from "../lib/league/chat-core";

describe("cleanMessage", () => {
  it("trims and normalises whitespace", () => {
    expect(cleanMessage("  bok ekipo \r\n\r\n\r\n\r\nšto ima?  ")).toBe("bok ekipo\n\nšto ima?");
  });

  it("strips control characters but keeps emoji and diacritics", () => {
    expect(cleanMessage("čćž\u0007 👏")).toBe("čćž 👏");
  });

  it("rejects empty and too long messages", () => {
    expect(cleanMessage("   \n  ")).toBeNull();
    expect(cleanMessage("a".repeat(MESSAGE_MAX))).toHaveLength(MESSAGE_MAX);
    expect(cleanMessage("a".repeat(MESSAGE_MAX + 1))).toBeNull();
  });
});

describe("reactions", () => {
  it("accepts only the fixed set", () => {
    expect(isReaction("👏")).toBe(true);
    expect(isReaction("💩")).toBe(false);
  });

  it("counts per fixture in the fixed order and marks the viewer's own", () => {
    const names: Record<string, string> = { me: "Ja", a: "Ana", b: "Bruno" };
    const summary = summarizeReactions(
      [
        { fixture_id: "f1", user_id: "a", emoji: "🔥" },
        { fixture_id: "f1", user_id: "me", emoji: "👏" },
        { fixture_id: "f1", user_id: "b", emoji: "👏" },
        { fixture_id: "f2", user_id: "a", emoji: "😂" },
        { fixture_id: "f2", user_id: "a", emoji: "💩" },
      ],
      "me",
      (id) => names[id] ?? "?",
    );
    expect(summary.f1).toEqual([
      { emoji: "👏", count: 2, mine: true, names: ["Ja", "Bruno"] },
      { emoji: "🔥", count: 1, mine: false, names: ["Ana"] },
    ]);
    expect(summary.f2).toEqual([{ emoji: "😂", count: 1, mine: false, names: ["Ana"] }]);
  });
});
