import { describe, expect, it } from "vitest";
import { reminderMessage } from "../lib/push/message";

describe("reminderMessage", () => {
  it("leads with the streak when there is one", () => {
    const m = reminderMessage({ streak: 5, inLeague: false });
    expect(m.title).toContain("🔥");
    expect(m.body).toContain("Niz od 5 dana");
    expect(m.tag).toBe("daily-reminder");
  });

  it("uses Croatian singular for 1, 21 and plural for 11", () => {
    expect(reminderMessage({ streak: 1, inLeague: false }).body).toContain("1 dan ");
    expect(reminderMessage({ streak: 21, inLeague: false }).body).toContain("21 dan ");
    expect(reminderMessage({ streak: 11, inLeague: false }).body).toContain("11 dana");
  });

  it("mentions the league round without a streak", () => {
    expect(reminderMessage({ streak: 0, inLeague: true }).body).toContain("kolo lige");
  });

  it("adds the league to a streak message", () => {
    expect(reminderMessage({ streak: 3, inLeague: true }).body).toContain("U ligi");
  });
});
