import { describe, expect, it } from "vitest";
import { type RawLeaderboardRow, shapeLeaderboard } from "../lib/game/leaderboard";

function row(place: number, id: string, players = 12): RawLeaderboardRow {
  return { place, user_id: id, display_name: `Igrač ${id}`, avatar_url: null, goals_for: 2, goals_against: 1, meters: 100, players };
}

describe("shapeLeaderboard", () => {
  it("keeps the viewer inside the top without a separate row", () => {
    const board = shapeLeaderboard([row(1, "a"), row(2, "me"), row(3, "c")], "me", 3);
    expect(board.top.map((r) => r.userId)).toEqual(["a", "me", "c"]);
    expect(board.top[1]?.isMe).toBe(true);
    expect(board.me).toBeNull();
    expect(board.myPlace).toBe(2);
    expect(board.players).toBe(12);
  });

  it("adds the viewer's row after the top when they are further down", () => {
    const board = shapeLeaderboard([row(1, "a"), row(2, "b"), row(9, "me")], "me", 2);
    expect(board.top.map((r) => r.userId)).toEqual(["a", "b"]);
    expect(board.me?.place).toBe(9);
    expect(board.myPlace).toBe(9);
  });

  it("shares places on ties and handles a viewer who didn't play", () => {
    const board = shapeLeaderboard([row(1, "a"), row(1, "b"), row(3, "c")], "nobody", 3);
    expect(board.top.map((r) => r.place)).toEqual([1, 1, 3]);
    expect(board.me).toBeNull();
    expect(board.myPlace).toBeNull();
  });

  it("is empty without finished matches", () => {
    expect(shapeLeaderboard([], "me")).toEqual({ players: 0, top: [], me: null, myPlace: null });
  });
});
