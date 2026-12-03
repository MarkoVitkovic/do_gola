export interface AnswerCandidate {
  readonly id: string;
  /** Already normalized with normalizeAnswer. */
  readonly keys: readonly string[];
}

const SPECIAL_LETTERS: Readonly<Record<string, string>> = {
  đ: "d",
  ø: "o",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ł: "l",
  ı: "i",
};

export function normalizeAnswer(input: string): string {
  return input
    .toLowerCase()
    .replace(/[đøßæœłı]/g, (letter) => SPECIAL_LETTERS[letter] ?? letter)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Word order ignored: "rodriguez james" and "james rodriguez" share this form. */
function sortedTokens(value: string): string {
  return value.split(" ").sort().join(" ");
}

function lastToken(value: string): string {
  const index = value.lastIndexOf(" ");
  return index === -1 ? value : value.slice(index + 1);
}

/** Typos allowed scale with length: short names must be exact, otherwise "Kane" would match "Kahn". */
export function allowedTypos(length: number): number {
  if (length < 5) return 0;
  if (length < 9) return 1;
  return 2;
}

/** Optimal string alignment distance (Levenshtein + adjacent transpositions) with early exit above max. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;

  const cols = b.length + 1;
  let prevPrev = new Array<number>(cols).fill(0);
  let prev = Array.from({ length: cols }, (_, j) => j);

  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array<number>(cols).fill(0);
    current[0] = i;
    let rowMin = i;
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min((prev[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (prevPrev[j - 2] ?? 0) + 1);
      }
      current[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
    prevPrev = prev;
    prev = current;
  }
  return prev[b.length] ?? max + 1;
}

function onlyId(ids: ReadonlySet<string>): string | null {
  if (ids.size !== 1) return null;
  const [id] = ids;
  return id ?? null;
}

export type Resolution =
  /** `partial`: only the surname matched (e.g. "Kane" for "Harry Kane"); the game asks to confirm. */
  | { readonly kind: "match"; readonly id: string; readonly partial: boolean }
  /** Several answers fit equally well (e.g. a shared surname); the player has to pick. */
  | { readonly kind: "ambiguous"; readonly ids: readonly string[] }
  | { readonly kind: "none" };

function resolved(ids: ReadonlySet<string>, partial: boolean): Resolution {
  const only = onlyId(ids);
  if (only) return { kind: "match", id: only, partial };
  return ids.size > 1 ? { kind: "ambiguous", ids: [...ids] } : { kind: "none" };
}

/** Resolves a raw answer to one valid answer, a set of equally good candidates, or nothing. */
export function resolveAnswer(raw: string, candidates: readonly AnswerCandidate[]): Resolution {
  const input = normalizeAnswer(raw);
  if (input.length < 2) return { kind: "none" };

  const exact = new Set(candidates.filter((c) => c.keys.includes(input)).map((c) => c.id));
  if (exact.size > 0) return resolved(exact, false);

  const singleWord = !input.includes(" ");

  // Right words, different order (e.g. surname first): accepted only after the player confirms.
  if (!singleWord) {
    const sortedInput = sortedTokens(input);
    const reordered = new Set(
      candidates.filter((c) => c.keys.some((key) => sortedTokens(key) === sortedInput)).map((c) => c.id),
    );
    if (reordered.size > 0) return resolved(reordered, true);
  }

  if (singleWord) {
    const bySurname = new Set(
      candidates
        .filter((c) => c.keys.some((key) => key.includes(" ") && lastToken(key) === input))
        .map((c) => c.id),
    );
    if (bySurname.size > 0) return resolved(bySurname, true);
  }

  const max = allowedTypos(input.length);
  if (max === 0) return { kind: "none" };

  const sortedInput = sortedTokens(input);
  let best = max + 1;
  let bestIds = new Set<string>();
  let bestPartial = false;
  for (const candidate of candidates) {
    for (const key of candidate.keys) {
      // [what the input is compared as, what it is compared to, needs confirmation]
      const targets: [string, string, boolean][] = [[input, key, false]];
      if (singleWord && key.includes(" ")) targets.push([input, lastToken(key), true]);
      // Reordered words with a typo: compare both sides with their words sorted.
      if (!singleWord && key.includes(" ")) targets.push([sortedInput, sortedTokens(key), true]);
      for (const [probe, target, partial] of targets) {
        const distance = editDistance(probe, target, max);
        if (distance < best) {
          best = distance;
          bestIds = new Set([candidate.id]);
          bestPartial = partial;
        } else if (distance === best && distance <= max) {
          bestIds.add(candidate.id);
          bestPartial ||= partial;
        }
      }
    }
  }

  return best <= max ? resolved(bestIds, bestPartial) : { kind: "none" };
}

/**
 * Resolves a raw answer to exactly one valid answer, or null.
 * Ambiguity is a miss here; the live game asks the player to pick instead (see resolveAnswer).
 */
export function matchAnswer(raw: string, candidates: readonly AnswerCandidate[]): string | null {
  const result = resolveAnswer(raw, candidates);
  return result.kind === "match" ? result.id : null;
}
