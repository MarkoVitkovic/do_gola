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

/**
 * Resolves a raw answer to exactly one valid answer, or null.
 * Ambiguity is always a miss: picking one of two candidates would be a coin flip the player can't see.
 */
export function matchAnswer(raw: string, candidates: readonly AnswerCandidate[]): string | null {
  const input = normalizeAnswer(raw);
  if (input.length < 2) return null;

  const exact = new Set(candidates.filter((c) => c.keys.includes(input)).map((c) => c.id));
  if (exact.size > 0) return onlyId(exact);

  const singleWord = !input.includes(" ");
  if (singleWord) {
    const bySurname = new Set(
      candidates
        .filter((c) => c.keys.some((key) => key.includes(" ") && lastToken(key) === input))
        .map((c) => c.id),
    );
    if (bySurname.size > 0) return onlyId(bySurname);
  }

  const max = allowedTypos(input.length);
  if (max === 0) return null;

  let best = max + 1;
  let bestIds = new Set<string>();
  for (const candidate of candidates) {
    for (const key of candidate.keys) {
      const targets = singleWord && key.includes(" ") ? [key, lastToken(key)] : [key];
      for (const target of targets) {
        const distance = editDistance(input, target, max);
        if (distance < best) {
          best = distance;
          bestIds = new Set([candidate.id]);
        } else if (distance === best && distance <= max) {
          bestIds.add(candidate.id);
        }
      }
    }
  }

  return best <= max ? onlyId(bestIds) : null;
}
