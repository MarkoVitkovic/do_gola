import { describe, expect, it } from "vitest";
import { type RawLeagueOverview, shapeOverview } from "../lib/league/admin-overview";

const TODAY = "2026-12-17";

function raw(over: Partial<RawLeagueOverview>): RawLeagueOverview {
  return {
    id: "l",
    name: "Liga",
    code: "ABC123",
    owner_name: "Ana",
    status: "active",
    absence_rule: "strict",
    season_start: "2026-12-01",
    season_end: "2026-12-30",
    created_at: "2026-11-30T10:00:00Z",
    members: 4,
    played_today: 0,
    last_match_day: null,
    last_message_at: null,
    messages: 0,
    ...over,
  };
}

describe("shapeOverview", () => {
  it("classifies league health", () => {
    const [active, quiet, dormant, forming] = [
      raw({ id: "a", played_today: 2, last_match_day: TODAY }),
      raw({ id: "q", last_match_day: "2026-12-14" }),
      raw({ id: "d", last_match_day: "2026-12-05" }),
      raw({ id: "f", status: "forming", season_start: null, season_end: null }),
    ].map((r) => shapeOverview([r], TODAY)[0]);
    expect(active?.health).toBe("active");
    expect(quiet?.health).toBe("quiet");
    expect(dormant?.health).toBe("dormant");
    expect(forming?.health).toBe("forming");
    expect(forming?.season).toBeNull();
  });

  it("takes the later of the last match and the last message, in Zagreb time", () => {
    const [l] = shapeOverview([raw({ last_match_day: "2026-12-10", last_message_at: "2026-12-16T23:30:00Z" })], TODAY);
    expect(l?.lastActivity).toBe(TODAY); // 00:30 in Zagreb
    expect(l?.health).toBe("active");
  });

  it("computes the current season and sorts by recent activity", () => {
    const leagues = shapeOverview(
      [raw({ id: "old", last_match_day: "2026-12-01" }), raw({ id: "new", last_match_day: "2026-12-16" }), raw({ id: "none" })],
      TODAY,
    );
    expect(leagues.map((l) => l.id)).toEqual(["new", "old", "none"]);
    expect(leagues[0]).toMatchObject({ season: 1, seasonEnd: "2026-12-30" });
  });
});
