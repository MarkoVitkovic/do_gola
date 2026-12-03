import { describe, expect, it } from "vitest";
import { applyAnswer, finishWithTimeouts, initialState, metersFor, type AnswerVerdict, type MatchState, tierForShare } from "../lib/game/engine";

const rare: AnswerVerdict = { kind: "correct", share: 0.001 }; // 50 m
const common: AnswerVerdict = { kind: "correct", share: 0.5 }; // 10 m
const wrong: AnswerVerdict = { kind: "wrong" };

function play(verdicts: AnswerVerdict[], from: MatchState = initialState()) {
  let state = from;
  const outcomes: string[] = [];
  for (const verdict of verdicts) {
    const result = applyAnswer(state, verdict);
    outcomes.push(result.outcome);
    state = result.next;
  }
  return { state, outcomes };
}

describe("tierForShare", () => {
  it("maps shares to meter tiers at the boundaries", () => {
    expect(tierForShare(0.2).meters).toBe(10);
    expect(tierForShare(0.19).meters).toBe(18);
    expect(tierForShare(0.03).meters).toBe(28);
    expect(tierForShare(0.01).meters).toBe(40);
    expect(tierForShare(0.0099).meters).toBe(50);
    expect(tierForShare(Number.NaN).meters).toBe(10);
  });
});

describe("applyAnswer", () => {
  it("scores after reaching 50 m and restarts from the centre", () => {
    const { state, outcomes } = play([common, { kind: "correct", share: 0.015 }]);
    expect(outcomes).toEqual(["gain", "goal"]);
    expect(state.goalsFor).toBe(1);
    expect(state.ball).toBe(0);
    expect(state.slot).toBe(3);
  });

  it("the rarest answer goes straight in", () => {
    const { state, outcomes } = play([rare]);
    expect(outcomes).toEqual(["goal"]);
    expect(state.goalsFor).toBe(1);
  });

  it("four common answers fall short of a goal", () => {
    const { state, outcomes } = play([common, common, common, common]);
    expect(outcomes).toEqual(["gain", "gain", "gain", "gain"]);
    expect(state.goalsFor).toBe(0);
  });

  it("a miss starts a counter that a correct answer stops", () => {
    const { state, outcomes } = play([wrong, common]);
    expect(outcomes).toEqual(["miss", "counter_stopped"]);
    expect(state.goalsAgainst).toBe(0);
    expect(state.phase).toBe("attack");
  });

  it("two misses in a row concede a goal", () => {
    const { state, outcomes } = play([wrong, wrong]);
    expect(outcomes).toEqual(["miss", "conceded"]);
    expect(state.goalsAgainst).toBe(1);
  });

  it("resets the ball at half time", () => {
    const { state } = play([rare, common, common, common]);
    expect(state.half).toBe(2);
    expect(state.slot).toBe(5);
    expect(state.ball).toBe(0);
  });

  it("a miss on the last category of a half goes to stoppage time", () => {
    const { state } = play([common, common, common, wrong]);
    expect(state.slot).toBe(9);
    expect(state.half).toBe(1);

    const conceded = applyAnswer(state, wrong);
    expect(conceded.outcome).toBe("conceded");
    expect(conceded.next).toMatchObject({ half: 2, slot: 5, goalsAgainst: 1 });
  });

  it("finishes after slot 8, or after stoppage slot 10", () => {
    const clean = play(Array<AnswerVerdict>(8).fill(common));
    expect(clean.state.finished).toBe(true);

    const late = play([...Array<AnswerVerdict>(7).fill(common), wrong]);
    expect(late.state).toMatchObject({ slot: 10, finished: false });
    expect(applyAnswer(late.state, common).next.finished).toBe(true);
  });

  it("refuses to play a finished match", () => {
    const { state } = play(Array<AnswerVerdict>(8).fill(common));
    expect(() => applyAnswer(state, common)).toThrow();
  });
});

describe("finishWithTimeouts", () => {
  it("plays out an abandoned match as alternating miss/conceded", () => {
    const state = finishWithTimeouts(initialState());
    expect(state.finished).toBe(true);
    expect(state.goalsFor).toBe(0);
    expect(state.goalsAgainst).toBe(4);
  });
});

describe("speed bonus", () => {
  it("scales metres by answer speed", () => {
    expect(metersFor(0.5, 3_000)).toBe(12);
    expect(metersFor(0.5, 5_000)).toBe(12);
    expect(metersFor(0.05, 7_000)).toBe(31);
    expect(metersFor(0.05, 15_000)).toBe(28);
    expect(metersFor(0.05)).toBe(28);
  });

  it("four fast common answers still fall short of a goal", () => {
    const fastCommon: AnswerVerdict = { kind: "correct", share: 0.5, responseMs: 2_000 };
    const { state } = play([fastCommon, fastCommon, fastCommon, fastCommon]);
    expect(state.goalsFor).toBe(0);
  });
});
