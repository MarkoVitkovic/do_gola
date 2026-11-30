import { GOAL_DISTANCE, type MoveOutcome } from "./engine";

/** The minimal move data needed to replay a match on the pitch. */
export interface FlowMove {
  readonly slot: number;
  readonly outcome: MoveOutcome;
  readonly meters: number;
}

export interface FlowStep {
  readonly slot: number;
  /** Metres from the halfway line, 0–50. */
  readonly from: number;
  readonly to: number;
  readonly goal: boolean;
}

export type AttackEnd =
  /** Ball in the net. */
  | "goal"
  /** Wrong answer or timeout: the opponent counters. */
  | "miss"
  /** Half-time or full-time whistle with the attack still alive. */
  | "whistle";

export interface CounterAttack {
  /** The move that decided the counter; null if the match ended before it was decided. */
  readonly slot: number | null;
  readonly result: "stopped" | "conceded" | "open";
}

export interface Attack {
  readonly half: 1 | 2;
  readonly steps: readonly FlowStep[];
  /** Furthest point reached, metres from the halfway line. */
  readonly reached: number;
  readonly end: AttackEnd;
  /** Slot of the missed answer when end === "miss". */
  readonly missSlot: number | null;
  readonly counter: CounterAttack | null;
}

export interface MatchFlow {
  readonly attacks: readonly Attack[];
  readonly goals: number;
  /** Closest distance to goal over attacks that did not score; null if every attack scored. */
  readonly closestMiss: number | null;
}

/** Slots 1–4 and the stoppage slot 9 belong to the first half. */
export function halfOfSlot(slot: number): 1 | 2 {
  return slot <= 4 || slot === 9 ? 1 : 2;
}

interface Draft {
  half: 1 | 2;
  steps: FlowStep[];
  end: AttackEnd;
  missSlot: number | null;
  counter: CounterAttack | null;
}

/** Replays the recorded moves (in play order) into attacks, mirroring the engine's rules. */
export function buildFlow(moves: readonly FlowMove[]): MatchFlow {
  const attacks: Draft[] = [];
  let current: Draft | null = null;
  let ball = 0;

  const open = (half: 1 | 2): Draft => {
    const attack: Draft = { half, steps: [], end: "whistle", missSlot: null, counter: null };
    attacks.push(attack);
    ball = 0;
    return attack;
  };

  for (const move of moves) {
    const half = halfOfSlot(move.slot);
    // Half-time: the ball goes back to the centre and a fresh attack starts.
    if (current && current.half !== half && current.end === "whistle") current = null;

    switch (move.outcome) {
      case "gain":
      case "goal": {
        if (!current || current.end !== "whistle") current = open(half);
        const goal = move.outcome === "goal";
        const to = goal ? GOAL_DISTANCE : Math.min(ball + move.meters, GOAL_DISTANCE);
        current.steps.push({ slot: move.slot, from: ball, to, goal });
        ball = to;
        if (goal) {
          current.end = "goal";
          current = null;
        }
        break;
      }
      case "miss": {
        if (!current || current.end !== "whistle") current = open(half);
        current.end = "miss";
        current.missSlot = move.slot;
        current.counter = { slot: null, result: "open" };
        break;
      }
      case "counter_stopped":
      case "conceded": {
        const missed = attacks.findLast((a) => a.counter?.result === "open");
        if (missed) {
          missed.counter = { slot: move.slot, result: move.outcome === "conceded" ? "conceded" : "stopped" };
        }
        current = null;
        break;
      }
    }
  }

  const finished: Attack[] = attacks.map((a) => ({
    half: a.half,
    steps: a.steps,
    reached: a.steps.at(-1)?.to ?? 0,
    end: a.end,
    missSlot: a.missSlot,
    counter: a.counter,
  }));
  const misses = finished.filter((a) => a.end !== "goal");

  return {
    attacks: finished,
    goals: finished.filter((a) => a.end === "goal").length,
    closestMiss: misses.length > 0 ? GOAL_DISTANCE - Math.max(...misses.map((a) => a.reached)) : null,
  };
}
