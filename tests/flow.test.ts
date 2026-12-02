import { describe, expect, it } from "vitest";
import { applyAnswer, initialState, type MatchState, tierForShare } from "../lib/game/engine";
import { buildFlow, type FlowMove, halfOfSlot } from "../lib/game/flow";

/** Plays answers through the real engine so the flow is checked against actual rules. */
function play(answers: readonly (number | null)[]): FlowMove[] {
  let state: MatchState = initialState();
  const moves: FlowMove[] = [];
  for (const share of answers) {
    if (state.finished) break;
    const slot = state.slot;
    const verdict = share === null ? ({ kind: "wrong" } as const) : ({ kind: "correct", share } as const);
    const { outcome, meters, next } = applyAnswer(state, verdict);
    moves.push({ slot, outcome, meters });
    state = next;
  }
  return moves;
}

const RARE = 0.015; // 40 m
const MID = 0.05; // 28 m
const COMMON = 0.5; // 10 m

describe("halfOfSlot", () => {
  it("puts stoppage slot 9 in the first half and 10 in the second", () => {
    expect([1, 4, 9].map(halfOfSlot)).toEqual([1, 1, 1]);
    expect([5, 8, 10].map(halfOfSlot)).toEqual([2, 2, 2]);
  });
});

describe("buildFlow", () => {
  it("is empty without moves", () => {
    expect(buildFlow([])).toEqual({ attacks: [], goals: 0, closestMiss: null });
  });

  it("tracks a scoring attack step by step", () => {
    expect(tierForShare(RARE).meters).toBe(40);
    const flow = buildFlow(play([RARE, MID]));
    expect(flow.goals).toBe(1);
    expect(flow.attacks[0]).toMatchObject({ half: 1, end: "goal", reached: 50, counter: null });
    expect(flow.attacks[0]?.steps).toEqual([
      { slot: 1, from: 0, to: 40, goal: false },
      { slot: 2, from: 40, to: 50, goal: true },
    ]);
  });

  it("ends an attack on a miss and resolves the counter", () => {
    const flow = buildFlow(play([MID, null, COMMON]));
    expect(flow.attacks[0]).toMatchObject({
      end: "miss",
      reached: 28,
      missSlot: 2,
      counter: { slot: 3, result: "stopped" },
    });
    expect(flow.closestMiss).toBe(22);
  });

  it("records a conceded goal after two misses", () => {
    const flow = buildFlow(play([null, null]));
    expect(flow.attacks).toHaveLength(1);
    expect(flow.attacks[0]).toMatchObject({ end: "miss", reached: 0, counter: { slot: 2, result: "conceded" } });
  });

  it("resolves a last-category miss in stoppage time and restarts at half-time", () => {
    // Slots 1–3 gain, slot 4 misses -> slot 9 decides the counter, then slot 5 kicks off half two.
    const flow = buildFlow(play([COMMON, COMMON, COMMON, null, COMMON, MID]));
    const [first, second] = flow.attacks;
    expect(first).toMatchObject({ half: 1, end: "miss", missSlot: 4, counter: { slot: 9, result: "stopped" } });
    expect(second).toMatchObject({ half: 2, reached: 28, end: "whistle" });
    expect(second?.steps[0]?.slot).toBe(5);
  });

  it("splits an attack still alive at half-time", () => {
    const flow = buildFlow(play([COMMON, COMMON, COMMON, COMMON, COMMON]));
    expect(flow.attacks.map((a) => [a.half, a.reached, a.end])).toEqual([
      [1, 40, "whistle"],
      [2, 10, "whistle"],
    ]);
  });

  it("plays a full match without losing moves", () => {
    const moves = play([RARE, MID, null, COMMON, MID, MID, null, null]);
    const flow = buildFlow(moves);
    const stepped = flow.attacks.flatMap((a) => a.steps.map((s) => s.slot));
    const missed = flow.attacks.flatMap((a) => (a.missSlot ? [a.missSlot] : []));
    const countered = flow.attacks.flatMap((a) => (a.counter?.slot ? [a.counter.slot] : []));
    expect([...stepped, ...missed, ...countered].sort((x, y) => x - y)).toEqual(moves.map((m) => m.slot).sort((x, y) => x - y));
  });
});
