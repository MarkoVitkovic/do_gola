import type { MatchState, MoveOutcome } from "./engine";
import type { DayInsights } from "./insights";
import type { DayLeaderboard } from "./leaderboard";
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

export interface LeagueGlance {
  readonly id: string;
  readonly name: string;
  /** Null while the league is still forming. */
  readonly position: number | null;
  readonly size: number;
  readonly todayDuel: { readonly opponent: string; readonly result: Result | null } | null;
}

export interface MonthGlance {
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  readonly points: number;
}

export interface PlayerGlance {
  readonly streak: number;
  readonly month: MonthGlance;
  readonly leagues: readonly LeagueGlance[];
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
      /** Only ever built once the viewer's own match is finished: it reveals the day's answers. */
      readonly insights: DayInsights;
      readonly glance: PlayerGlance;
      /** Answer-report status per slot; slots that can't be reported are absent. */
      readonly reports: Readonly<Record<number, ReportState>>;
      /** Public top of the day; absent in the demo. */
      readonly leaderboard?: DayLeaderboard;
      /** A practice match on a fixed past day: nothing was recorded. */
      readonly demo?: true;
    };

/** "none": a wrong typed answer that hasn't been reported yet. */
export type ReportState = "none" | "pending" | "approved" | "rejected";

export interface SubmitResult {
  /** null when the submit was stale; the client should reload the game. */
  readonly move: MoveView | null;
  readonly state: MatchState | null;
  /**
   * The answer fits several valid answers equally well (e.g. a shared surname). Nothing was
   * recorded and the clock keeps running; the player should type the full name. The candidates
   * are deliberately not revealed.
   */
  readonly ambiguous?: true;
  /**
   * Only the surname matched one valid answer. Nothing was recorded; the player confirms by
   * sending this full name back as plain text, or keeps typing.
   */
  readonly confirm?: string;
}
