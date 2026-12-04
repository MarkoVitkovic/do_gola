export const GOAL_DISTANCE = 50;
export const ANSWER_WINDOW_MS = 25_000;
/** Tolerance for network latency between the client timer hitting zero and the request landing. */
export const NETWORK_GRACE_MS = 2_000;
export const TOTAL_SLOTS = 10;

export type Half = 1 | 2;
export type Phase = "attack" | "defend";
export type MoveOutcome = "gain" | "goal" | "miss" | "counter_stopped" | "conceded";

const FIRST_SLOT: Record<Half, number> = { 1: 1, 2: 5 };
const LAST_REGULAR_SLOT: Record<Half, number> = { 1: 4, 2: 8 };
const STOPPAGE_SLOT: Record<Half, number> = { 1: 9, 2: 10 };

export interface MatchState {
  readonly half: Half;
  readonly slot: number;
  readonly ball: number;
  readonly phase: Phase;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly finished: boolean;
}

export type AnswerVerdict =
  /** responseMs: time from serving the category to the answer; omitted means no speed bonus. */
  | { readonly kind: "correct"; readonly share: number; readonly responseMs?: number }
  | { readonly kind: "wrong" }
  | { readonly kind: "timeout" };

export interface MoveResult {
  readonly outcome: MoveOutcome;
  readonly meters: number;
  readonly next: MatchState;
}

export interface MeterTier {
  readonly minShare: number;
  readonly meters: number;
  readonly label: string;
}

/** Ordered from most common to rarest; the first tier whose minShare the answer reaches wins. */
export const METER_TIERS: readonly MeterTier[] = [
  { minShare: 0.2, meters: 10, label: "Kratki pas" },
  { minShare: 0.1, meters: 18, label: "Dodavanje" },
  { minShare: 0.03, meters: 28, label: "Prodor" },
  { minShare: 0.01, meters: 40, label: "Duga lopta" },
  // The rarest answers go straight in: a lone run from the halfway line.
  { minShare: 0, meters: 50, label: "Solo prodor" },
];

export interface SpeedTier {
  readonly maxMs: number;
  readonly factor: number;
}

/** Faster correct answers carry the ball further. Ordered fastest first; slower answers get no bonus. */
export const SPEED_TIERS: readonly SpeedTier[] = [
  { maxMs: 5_000, factor: 1.2 },
  { maxMs: 10_000, factor: 1.1 },
];

export function speedFactor(responseMs: number | undefined): number {
  if (responseMs === undefined || !Number.isFinite(responseMs)) return 1;
  return SPEED_TIERS.find((tier) => responseMs <= tier.maxMs)?.factor ?? 1;
}

/** Metres for a correct answer: rarity tier scaled by speed. */
export function metersFor(share: number, responseMs?: number): number {
  return Math.round(tierForShare(share).meters * speedFactor(responseMs));
}

export function initialState(): MatchState {
  return { half: 1, slot: 1, ball: 0, phase: "attack", goalsFor: 0, goalsAgainst: 0, finished: false };
}

export function isStoppageSlot(slot: number): boolean {
  return slot === STOPPAGE_SLOT[1] || slot === STOPPAGE_SLOT[2];
}

export function tierForShare(share: number): MeterTier {
  const safeShare = Number.isFinite(share) ? Math.min(Math.max(share, 0), 1) : 1;
  const tier = METER_TIERS.find((candidate) => safeShare >= candidate.minShare);
  if (!tier) throw new Error("METER_TIERS must end with a minShare of 0");
  return tier;
}

export function applyAnswer(state: MatchState, verdict: AnswerVerdict): MoveResult {
  if (state.finished) throw new Error("Match is already finished");

  const correct = verdict.kind === "correct";
  let { ball, phase, goalsFor, goalsAgainst } = state;
  let outcome: MoveOutcome;
  let meters = 0;

  if (phase === "defend") {
    // The previous answer was a miss, so this answer decides whether the counter-attack scores.
    outcome = correct ? "counter_stopped" : "conceded";
    if (!correct) goalsAgainst += 1;
    phase = "attack";
    ball = 0;
  } else if (verdict.kind === "correct") {
    meters = metersFor(verdict.share, verdict.responseMs);
    ball += meters;
    if (ball >= GOAL_DISTANCE) {
      outcome = "goal";
      goalsFor += 1;
      ball = 0;
    } else {
      outcome = "gain";
    }
  } else {
    outcome = "miss";
    ball = 0;
    phase = "defend";
  }

  return { outcome, meters, next: advance({ ...state, ball, phase, goalsFor, goalsAgainst }) };
}

function kickoffSecondHalf(state: MatchState): MatchState {
  return { ...state, half: 2, slot: FIRST_SLOT[2], ball: 0, phase: "attack" };
}

function advance(state: MatchState): MatchState {
  const { slot, half } = state;

  if (slot === STOPPAGE_SLOT[1]) return kickoffSecondHalf(state);
  if (slot === STOPPAGE_SLOT[2]) return { ...state, finished: true };

  if (slot === LAST_REGULAR_SLOT[half]) {
    // An unresolved counter-attack at the end of a half is decided in stoppage time.
    if (state.phase === "defend") return { ...state, slot: STOPPAGE_SLOT[half] };
    return half === 1 ? kickoffSecondHalf(state) : { ...state, finished: true };
  }

  return { ...state, slot: slot + 1 };
}

/** Plays out an abandoned match: every unanswered category counts as a timeout. */
export function finishWithTimeouts(state: MatchState): MatchState {
  let current = state;
  for (let guard = 0; !current.finished && guard <= TOTAL_SLOTS; guard += 1) {
    current = applyAnswer(current, { kind: "timeout" }).next;
  }
  return current;
}
