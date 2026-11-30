import type { MatchState, MoveOutcome } from "./engine";
import type { Result } from "./result";

export interface MoveView {
  readonly slot: number;
  readonly prompt: string;
  readonly answer: string | null;
  /** Canonical name of the accepted answer; only the player's own answer is ever revealed. */
  readonly matchedLabel: string | null;
  readonly outcome: MoveOutcome;
  readonly meters: number;
  readonly share: number | null;
}

export interface CurrentCategory {
  readonly slot: number;
  readonly prompt: string;
  readonly remainingMs: number;
  readonly isStoppage: boolean;
}

export interface BenchmarkView {
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly sample: number;
  readonly result: Result;
  /** True while the day is still running and the median can move. */
  readonly provisional: boolean;
}

export type GameView =
  | { readonly status: "no_set"; readonly day: string }
  | {
      readonly status: "playing";
      readonly day: string;
      readonly state: MatchState;
      readonly current: CurrentCategory;
      readonly history: readonly MoveView[];
    }
  | {
      readonly status: "finished";
      readonly day: string;
      readonly state: MatchState;
      readonly history: readonly MoveView[];
      readonly benchmark: BenchmarkView;
    };

export interface SubmitResult {
  /** null when the submit was stale; the client should reload the game. */
  readonly move: MoveView | null;
  readonly state: MatchState | null;
}
