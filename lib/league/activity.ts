import "server-only";
import { ensure, ensureMaybe, ensureOk } from "../errors";
import { chatMessagePush, reactionPush } from "../push/message";
import { sendToUsers } from "../push/service";
import { supabaseAdmin } from "../supabase/admin";
import type { ChatMessage } from "./chat-core";

/** Members who opened the league this recently are reading the chat live: no push for them. */
const ACTIVE_MS = 45_000;

export interface LeagueUnread {
  readonly messages: number;
  readonly reactions: number;
}

/** league id -> unread activity; leagues with nothing new are absent. */
export type UnreadByLeague = Readonly<Record<string, LeagueUnread>>;

export async function loadUnread(userId: string): Promise<UnreadByLeague> {
  const { data, error } = await supabaseAdmin().rpc("league_unread", { p_user: userId });
  if (error?.code === "PGRST202") return {}; // before migration 0013
  const rows = ensure({ data, error }, "load unread");
  return Object.fromEntries(
    rows
      .filter((r) => r.messages + r.reactions > 0)
      .map((r) => [r.league_id, { messages: r.messages, reactions: r.reactions }]),
  );
}

export function unreadTotal(unread: UnreadByLeague): number {
  return Object.values(unread).reduce((sum, u) => sum + u.messages + u.reactions, 0);
}

/** Opening the league (or polling its chat) reads everything up to now. */
export async function markLeagueSeen(userId: string, leagueId: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("league_members")
    .update({ seen_at: new Date().toISOString() })
    .eq("league_id", leagueId)
    .eq("user_id", userId);
  // Before migration 0013 the column doesn't exist; reading the league must not fail for that.
  if (error && error.code !== "42703" && error.code !== "PGRST204") ensureOk({ error }, "mark league seen");
}

/** Push to every other member who isn't looking at the league right now. */
export async function notifyLeagueMessage(leagueId: string, message: ChatMessage): Promise<void> {
  const db = supabaseAdmin();
  const [league, members] = await Promise.all([
    ensureMaybe(await db.from("leagues").select("name").eq("id", leagueId).maybeSingle(), "load league"),
    ensure(await db.from("league_members").select("user_id, seen_at").eq("league_id", leagueId), "load members"),
  ]);
  if (!league) return;
  const now = Date.now();
  const recipients = members
    .filter((m) => m.user_id !== message.userId && now - Date.parse(m.seen_at) > ACTIVE_MS)
    .map((m) => m.user_id);
  await sendToUsers(
    recipients,
    chatMessagePush({ leagueId, leagueName: league.name, author: message.name, body: message.body, spoiler: message.spoiler }),
  );
}

/** Push to the players of the duel, except the one who reacted. */
export async function notifyReaction(fixtureId: string, reactorId: string, emoji: string, today: string): Promise<void> {
  const db = supabaseAdmin();
  const fixture = ensureMaybe(
    await db.from("fixtures").select("league_id, day, home_id, away_id").eq("id", fixtureId).maybeSingle(),
    "load fixture",
  );
  if (!fixture) return;
  const recipients = [fixture.home_id, fixture.away_id].filter((id): id is string => id !== null && id !== reactorId);
  if (recipients.length === 0) return;
  const [league, reactor] = await Promise.all([
    ensureMaybe(await db.from("leagues").select("name").eq("id", fixture.league_id).maybeSingle(), "load league"),
    ensureMaybe(await db.from("profiles").select("display_name").eq("id", reactorId).maybeSingle(), "load reactor"),
  ]);
  if (!league || !reactor) return;
  await sendToUsers(
    recipients,
    reactionPush({
      leagueId: fixture.league_id,
      leagueName: league.name,
      reactor: reactor.display_name,
      emoji,
      fixtureId,
      url: fixture.day === today ? `/lige/${fixture.league_id}` : `/lige/${fixture.league_id}/dan/${fixture.day}`,
    }),
  );
}
