import { describe, expect, it } from "vitest";
import { type Override, rescoreMatch, type StoredMove } from "../lib/game/rescore";

const right = (slot: number, share = 0.5): StoredMove => ({
  slot,
  rawAnswer: "x",
  answerId: `a${slot}`,
  share,
  responseMs: 15_000,
});
const wrong = (slot: number): StoredMove => ({ slot, rawAnswer: "nope", answerId: null, share: null, responseMs: 15_000 });
const timeout = (slot: number): StoredMove => ({ slot, rawAnswer: null, answerId: null, share: null, responseMs: null });

const accept = (slot: number, share = 0.005): [number, Override] => [slot, { answerId: "new", share }];

describe("rescoreMatch", () => {
  it("replays an unchanged match to the same result", () => {
    const moves = [right(1), right(2), right(3), right(4), right(5), right(6), right(7), right(8)];
    const { state, dropSlots } = rescoreMatch(moves, new Map());
    expect(state).toMatchObject({ finished: true, goalsFor: 0, goalsAgainst: 0 });
    expect(dropSlots).toEqual([]);
  });

  it("turns a conceded goal into a stopped counter", () => {
    // Slots 1 and 2 wrong -> conceded. Accepting slot 2 stops the counter instead.
    const moves = [wrong(1), wrong(2), right(3), right(4), right(5), right(6), right(7), right(8)];
    expect(rescoreMatch(moves, new Map()).state.goalsAgainst).toBe(1);

    const { state, moves: after } = rescoreMatch(moves, new Map([accept(2)]));
    expect(state.goalsAgainst).toBe(0);
    expect(after[1]).toMatchObject({ slot: 2, outcome: "counter_stopped", answerId: "new" });
  });

  it("turns an accepted rare answer into a goal", () => {
    const moves = [wrong(1), right(2), right(3), right(4), right(5), right(6), right(7), right(8)];
    const { state, moves: after } = rescoreMatch(moves, new Map([accept(1)]));
    expect(after[0]).toMatchObject({ outcome: "goal", meters: 50 });
    expect(state.goalsFor).toBe(1);
  });

  it("drops a stoppage-time category the replay no longer needs", () => {
    // Slot 4 missed -> slot 9 decided the counter. Accepting slot 4 means no stoppage time.
    const moves = [right(1), right(2), right(3), wrong(4), wrong(9), right(5), right(6), right(7), right(8)];
    expect(rescoreMatch(moves, new Map()).state.goalsAgainst).toBe(1);

    const { state, dropSlots, moves: after } = rescoreMatch(moves, new Map([accept(4, 0.5)]));
    expect(dropSlots).toEqual([9]);
    expect(after.map((m) => m.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(state).toMatchObject({ finished: true, goalsAgainst: 0 });
  });

  it("keeps timeouts as misses", () => {
    const moves = [timeout(1), timeout(2), right(3), right(4), right(5), right(6), right(7), right(8)];
    expect(rescoreMatch(moves, new Map()).state.goalsAgainst).toBe(1);
  });

  it("throws on an incomplete match", () => {
    expect(() => rescoreMatch([right(1), right(2)], new Map())).toThrow();
  });
});

describe("rescoreMatch speed", () => {
  it("keeps the original speed bonus of an accepted answer", () => {
    const fast: StoredMove = { slot: 1, rawAnswer: "nope", answerId: null, share: null, responseMs: 3_000 };
    const moves = [fast, right(2), right(3), right(4), right(5), right(6), right(7), right(8)];
    const { moves: after } = rescoreMatch(moves, new Map([[1, { answerId: "new", share: 0.05 }]]));
    expect(after[0]?.meters).toBe(34); // 28 m x 1.2
  });
});
