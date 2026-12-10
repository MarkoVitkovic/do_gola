/** Pure rules for the league chat and duel reactions; loading lives in chat.ts. */

export const MESSAGE_MAX = 500;
export const MESSAGES_PAGE = 40;
/** Minimum gap between two messages of the same player, against accidental double sends and spam. */
export const MESSAGE_COOLDOWN_MS = 2_000;

export const REACTIONS = ["👏", "😂", "🔥", "😬", "😮"] as const;
export type Reaction = (typeof REACTIONS)[number];

export function isReaction(value: string): value is Reaction {
  return (REACTIONS as readonly string[]).includes(value);
}

/**
 * Trims, normalises line endings, collapses runs of blank lines and strips control characters.
 * Returns null when nothing is left or the text is too long.
 */
export function cleanMessage(raw: string): string | null {
  const text = raw
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex -- deliberately removing control characters
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length === 0 || text.length > MESSAGE_MAX) return null;
  return text;
}

export interface ChatMessage {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly body: string;
  readonly spoiler: boolean;
  readonly createdAt: string;
  readonly mine: boolean;
  /** Own messages, or any message for the league owner. */
  readonly canDelete: boolean;
}

export interface ReactionCount {
  readonly emoji: Reaction;
  readonly count: number;
  readonly mine: boolean;
  /** Who reacted, for the tooltip. */
  readonly names: readonly string[];
}

/** fixture id -> reactions in the fixed REACTIONS order, only those with at least one vote. */
export type FixtureReactions = Readonly<Record<string, readonly ReactionCount[]>>;

export function summarizeReactions(
  rows: readonly { readonly fixture_id: string; readonly user_id: string; readonly emoji: string }[],
  userId: string,
  nameOf: (id: string) => string,
): FixtureReactions {
  const byFixture = new Map<string, Map<Reaction, string[]>>();
  for (const row of rows) {
    if (!isReaction(row.emoji)) continue;
    const perEmoji = byFixture.get(row.fixture_id) ?? new Map<Reaction, string[]>();
    perEmoji.set(row.emoji, [...(perEmoji.get(row.emoji) ?? []), row.user_id]);
    byFixture.set(row.fixture_id, perEmoji);
  }
  const out: Record<string, ReactionCount[]> = {};
  for (const [fixtureId, perEmoji] of byFixture) {
    out[fixtureId] = REACTIONS.flatMap((emoji) => {
      const users = perEmoji.get(emoji);
      if (!users || users.length === 0) return [];
      return [{ emoji, count: users.length, mine: users.includes(userId), names: users.map(nameOf) }];
    });
  }
  return out;
}
