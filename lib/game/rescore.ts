import { type AnswerVerdict, applyAnswer, initialState, type MatchState, type MoveOutcome } from "./engine";

export interface StoredMove {
  readonly slot: number;
  readonly rawAnswer: string | null;
  readonly answerId: string | null;
  readonly share: number | null;
  /** Kept so a rescore preserves the speed bonus; null for unanswered moves. */
  readonly responseMs: number | null;
}

/** A move that was judged wrong and is now accepted. */
export interface Override {
  readonly answerId: string;
  readonly share: number;
}

export interface RescoredMove {
  readonly slot: number;
  readonly answerId: string | null;
  readonly share: number | null;
  readonly meters: number;
  readonly outcome: MoveOutcome;
}

export interface Rescore {
  readonly moves: readonly RescoredMove[];
  /** Stoppage slots the replay no longer reaches (the counter they decided never happened). */
  readonly dropSlots: readonly number[];
  readonly state: MatchState;
}

function verdictFor(move: StoredMove, override: Override | undefined): AnswerVerdict {
  const responseMs = move.responseMs ?? undefined;
  if (override) return { kind: "correct", share: override.share, responseMs };
  if (move.answerId !== null) return { kind: "correct", share: move.share ?? 1, responseMs };
  return move.rawAnswer === null ? { kind: "timeout" } : { kind: "wrong" };
}

/**
 * Replays a finished match through the engine with some wrong answers turned correct.
 *
 * `moves` must be in the order they were played. Accepting an answer only ever turns a miss into
 * a correct answer, which can make a stoppage-time category unnecessary but never requires one
 * that wasn't played; anything else means the input is inconsistent and throws.
 */
export function rescoreMatch(moves: readonly StoredMove[], overrides: ReadonlyMap<number, Override>): Rescore {
  let state = initialState();
  const rescored: RescoredMove[] = [];
  const dropSlots: number[] = [];

  for (const move of moves) {
    if (state.finished || move.slot !== state.slot) {
      dropSlots.push(move.slot);
      continue;
    }
    const override = overrides.get(move.slot);
    const { outcome, meters, next } = applyAnswer(state, verdictFor(move, override));
    rescored.push({
      slot: move.slot,
      answerId: override?.answerId ?? move.answerId,
      share: override?.share ?? move.share,
      meters,
      outcome,
    });
    state = next;
  }

  if (!state.finished) throw new Error("Rescore did not reach the final whistle");
  return { moves: rescored, dropSlots, state };
}
