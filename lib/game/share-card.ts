import { buildFlow, type Attack, type FlowMove } from "./flow";
import type { Result, Score } from "./result";

/**
 * Everything the share image shows. Deliberately no categories or answers: the image is meant
 * for people who may not have played the day yet.
 */
export interface ShareCardModel {
  readonly day: string;
  readonly name: string;
  readonly score: Score;
  readonly result: Result;
  readonly benchmark: Score;
  readonly betterThanPercent: number | null;
  readonly halves: readonly { readonly half: 1 | 2; readonly attacks: readonly Attack[] }[];
  readonly goals: number;
  readonly closestMiss: number | null;
  /** Host shown in the footer, e.g. "dogola.hr". */
  readonly site: string;
}

export interface ShareCardInput {
  readonly day: string;
  readonly name: string;
  readonly score: Score;
  readonly result: Result;
  readonly benchmark: Score;
  readonly betterThanPercent: number | null;
  readonly moves: readonly FlowMove[];
  readonly site: string;
}

const NAME_MAX = 22;

export function shareCardModel(input: ShareCardInput): ShareCardModel {
  const flow = buildFlow(input.moves);
  const name = input.name.trim();
  return {
    day: input.day,
    name: name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1).trimEnd()}…` : name,
    score: input.score,
    result: input.result,
    benchmark: input.benchmark,
    betterThanPercent: input.betterThanPercent,
    halves: ([1, 2] as const).map((half) => ({ half, attacks: flow.attacks.filter((a) => a.half === half) })),
    goals: flow.goals,
    closestMiss: flow.closestMiss,
    site: input.site,
  };
}

/** "https://www.dogola.hr/" -> "dogola.hr". */
export function siteHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
