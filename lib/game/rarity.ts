/**
 * How many pseudo-answers the curated prior is worth. Higher values keep early players'
 * scores stable but slow down convergence to the real distribution.
 */
export const PRIOR_WEIGHT = 40;

export interface ShareInput {
  /** Earlier players who gave the same answer (excluding the current player). */
  readonly sameCount: number;
  /** Earlier players who gave any correct answer to this category. */
  readonly totalCount: number;
  readonly priorShare: number;
}

/**
 * Bayesian-smoothed share of players who gave this answer. Solves the cold start:
 * the first player of the day gets the curated estimate instead of a meaningless 0 % or 100 %.
 */
export function smoothedShare({ sameCount, totalCount, priorShare }: ShareInput): number {
  if (sameCount < 0 || totalCount < sameCount) throw new Error("Invalid rarity counts");
  const prior = Math.min(Math.max(priorShare, 0.0001), 1);
  return (sameCount + prior * PRIOR_WEIGHT) / (totalCount + PRIOR_WEIGHT);
}
