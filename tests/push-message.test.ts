import { describe, expect, it } from "vitest";
import { chatMessagePush, reactionPush, reminderMessage, rescueMessage } from "../lib/push/message";

describe("reminderMessage", () => {
  it("leads with the streak when there is one", () => {
    const m = reminderMessage({ streak: 5, streakProtected: false, inLeague: false });
    expect(m.title).toContain("🔥");
    expect(m.body).toContain("Niz od 5 dana");
    expect(m.tag).toBe("daily-reminder");
  });

  it("uses Croatian singular for 1, 21 and plural for 11", () => {
    expect(reminderMessage({ streak: 1, streakProtected: false, inLeague: false }).body).toContain("1 dan ");
    expect(reminderMessage({ streak: 21, streakProtected: false, inLeague: false }).body).toContain("21 dan ");
    expect(reminderMessage({ streak: 11, streakProtected: false, inLeague: false }).body).toContain("11 dana");
  });

  it("says when the shield covers today", () => {
    expect(reminderMessage({ streak: 4, streakProtected: true, inLeague: false }).body).toContain("čuva zaštita");
  });

  it("mentions the league round without a streak", () => {
    expect(reminderMessage({ streak: 0, streakProtected: false, inLeague: true }).body).toContain("kolo lige");
  });

  it("adds the league to a streak message", () => {
    expect(reminderMessage({ streak: 3, streakProtected: false, inLeague: true }).body).toContain("U ligi");
  });
});

describe("streak rescue", () => {
  it("tells the player the streak survived and today decides it", () => {
    const m = rescueMessage(6);
    expect(m.body).toContain("niz od 6 dana");
    expect(m.body).toContain("Danas");
    expect(m.tag).toBe("streak-rescue");
  });

  it("makes the evening reminder a last call after a forgiven day", () => {
    const m = reminderMessage({ streak: 6, streakProtected: false, shieldedYesterday: true, inLeague: false });
    expect(m.title).toContain("Zadnja prilika");
  });
});

describe("league activity pushes", () => {
  const base = { leagueId: "l1", leagueName: "Ekipa", author: "Ana" };

  it("previews a chat message, flattened and shortened", () => {
    const m = chatMessagePush({ ...base, body: `bok\n\nekipo ${"x".repeat(200)}`, spoiler: false });
    expect(m.body.startsWith("Ana: bok ekipo")).toBe(true);
    expect(m.body.length).toBeLessThanOrEqual("Ana: ".length + 120);
    expect(m).toMatchObject({ url: "/lige/l1", tag: "chat-l1", badge: true });
  });

  it("never puts spoiler text on the lock screen", () => {
    const m = chatMessagePush({ ...base, body: "tajni odgovor", spoiler: true });
    expect(m.body).not.toContain("tajni");
    expect(m.body).toContain("spoiler");
  });

  it("names who reacted and links to the duel", () => {
    const m = reactionPush({ leagueId: "l1", leagueName: "Ekipa", reactor: "Bruno", emoji: "🔥", url: "/lige/l1/dan/2026-12-09", fixtureId: "f1" });
    expect(m.body).toBe("Bruno je reagirao 🔥 na tvoj dvoboj.");
    expect(m).toMatchObject({ url: "/lige/l1/dan/2026-12-09", tag: "reaction-f1", badge: true });
  });
});

