import "server-only";
import { AppError, ensure, ensureMaybe, ensureOk } from "../errors";
import { type AdminClient, supabaseAdmin } from "../supabase/admin";
import type { LeagueMessageRow } from "../supabase/database.types";
import {
  type ChatMessage,
  cleanMessage,
  type FixtureReactions,
  MESSAGE_COOLDOWN_MS,
  MESSAGE_MAX,
  MESSAGES_PAGE,
  type Reaction,
  summarizeReactions,
} from "./chat-core";

interface Membership {
  readonly db: AdminClient;
  readonly isOwner: boolean;
}

async function membership(userId: string, leagueId: string): Promise<Membership> {
  const db = supabaseAdmin();
  const [league, member] = await Promise.all([
    ensureMaybe(await db.from("leagues").select("owner_id").eq("id", leagueId).maybeSingle(), "load league"),
    ensureMaybe(
      await db.from("league_members").select("user_id").eq("league_id", leagueId).eq("user_id", userId).maybeSingle(),
      "load membership",
    ),
  ]);
  if (!league || !member) throw new AppError("not_member", "Nisi član ove lige.");
  return { db, isOwner: league.owner_id === userId };
}

async function toMessages(
  db: AdminClient,
  rows: readonly LeagueMessageRow[],
  userId: string,
  isOwner: boolean,
): Promise<ChatMessage[]> {
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const profiles =
    ids.length === 0
      ? []
      : ensure(await db.from("profiles").select("id, display_name, avatar_url").in("id", ids), "load chat profiles");
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: byId.get(r.user_id)?.display_name ?? "Bivši igrač",
    avatarUrl: byId.get(r.user_id)?.avatar_url ?? null,
    body: r.body,
    spoiler: r.spoiler,
    createdAt: r.created_at,
    mine: r.user_id === userId,
    canDelete: r.user_id === userId || isOwner,
  }));
}

export interface ChatPage {
  /** Oldest first. */
  readonly messages: readonly ChatMessage[];
  /** More messages exist before the first one. */
  readonly hasOlder: boolean;
}

/**
 * Messages of a league, oldest first. `after` returns only newer messages (polling);
 * `before` returns the page just before that time ("load older").
 */
export async function listMessages(
  userId: string,
  leagueId: string,
  opts: { readonly after?: string; readonly before?: string } = {},
): Promise<ChatPage> {
  const { db, isOwner } = await membership(userId, leagueId);
  let query = db.from("league_messages").select("*").eq("league_id", leagueId);
  if (opts.after) query = query.gt("created_at", opts.after);
  if (opts.before) query = query.lt("created_at", opts.before);
  const rows = ensure(
    await query.order("created_at", { ascending: false }).limit(MESSAGES_PAGE + 1),
    "load messages",
  );
  const page = rows.slice(0, MESSAGES_PAGE).reverse();
  return {
    messages: await toMessages(db, page, userId, isOwner),
    hasOlder: !opts.after && rows.length > MESSAGES_PAGE,
  };
}

export async function postMessage(userId: string, leagueId: string, rawBody: string, spoiler: boolean): Promise<ChatMessage> {
  const body = cleanMessage(rawBody);
  if (body === null) {
    throw new AppError(
      "bad_message",
      rawBody.trim().length === 0 ? "Poruka je prazna." : `Poruka može imati najviše ${MESSAGE_MAX} znakova.`,
    );
  }
  const { db, isOwner } = await membership(userId, leagueId);

  const last = ensureMaybe(
    await db
      .from("league_messages")
      .select("created_at")
      .eq("league_id", leagueId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "load last message",
  );
  if (last && Date.now() - Date.parse(last.created_at) < MESSAGE_COOLDOWN_MS) {
    throw new AppError("too_fast", "Polako, pričekaj sekundu.");
  }

  const row = ensure(
    await db.from("league_messages").insert({ league_id: leagueId, user_id: userId, body, spoiler }).select("*").single(),
    "insert message",
  );
  const [message] = await toMessages(db, [row], userId, isOwner);
  if (!message) throw new Error("insert message: no row");
  return message;
}

export async function deleteMessage(userId: string, messageId: string): Promise<void> {
  const db = supabaseAdmin();
  const row = ensureMaybe(
    await db.from("league_messages").select("league_id, user_id").eq("id", messageId).maybeSingle(),
    "load message",
  );
  if (!row) return;
  const { isOwner } = await membership(userId, row.league_id);
  if (row.user_id !== userId && !isOwner) throw new AppError("forbidden", "Ne možeš obrisati tuđu poruku.");
  ensureOk(await db.from("league_messages").delete().eq("id", messageId), "delete message");
}

/** Reactions on the given fixtures of one league. */
export async function loadReactions(
  db: AdminClient,
  fixtureIds: readonly string[],
  userId: string,
  nameOf: (id: string) => string,
): Promise<FixtureReactions> {
  if (fixtureIds.length === 0) return {};
  const rows = ensure(
    await db.from("fixture_reactions").select("fixture_id, user_id, emoji").in("fixture_id", fixtureIds).order("created_at"),
    "load reactions",
  );
  return summarizeReactions(rows, userId, nameOf);
}

/**
 * Adds or removes the viewer's reaction on a duel. Only members of the fixture's league, and only
 * on duels whose day has started (today's or past), never on future fixtures.
 */
/** Returns true when the reaction was added, false when it was taken back. */
export async function toggleReaction(userId: string, fixtureId: string, emoji: Reaction, today: string): Promise<boolean> {
  const db = supabaseAdmin();
  const fixture = ensureMaybe(
    await db.from("fixtures").select("league_id, day").eq("id", fixtureId).maybeSingle(),
    "load fixture",
  );
  if (!fixture || fixture.day > today) throw new AppError("no_fixture", "Taj dvoboj ne postoji.");
  await membership(userId, fixture.league_id);

  const existing = ensureMaybe(
    await db
      .from("fixture_reactions")
      .select("emoji")
      .eq("fixture_id", fixtureId)
      .eq("user_id", userId)
      .eq("emoji", emoji)
      .maybeSingle(),
    "load reaction",
  );
  if (existing) {
    ensureOk(
      await db.from("fixture_reactions").delete().eq("fixture_id", fixtureId).eq("user_id", userId).eq("emoji", emoji),
      "remove reaction",
    );
    return false;
  }
  const { error } = await db.from("fixture_reactions").insert({ fixture_id: fixtureId, user_id: userId, emoji });
  // A double click races the insert; the reaction is there either way, but only the first one notifies.
  if (error && error.code === "23505") return false;
  if (error) ensureOk({ error }, "add reaction");
  return true;
}

/** Account deletion: the player's messages and reactions are personal data. */
export async function deleteChatData(userId: string): Promise<void> {
  const db = supabaseAdmin();
  ensureOk(await db.from("league_messages").delete().eq("user_id", userId), "delete messages");
  ensureOk(await db.from("fixture_reactions").delete().eq("user_id", userId), "delete reactions");
}
