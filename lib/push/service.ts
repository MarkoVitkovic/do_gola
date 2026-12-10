import "server-only";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { z } from "zod";
import { gameDay } from "../day";
import { ensure, ensureOk } from "../errors";
import { isSetComplete, loadCategories } from "../game/service";
import { loadProfile } from "../profile";
import { supabaseAdmin } from "../supabase/admin";
import type { PushSubscriptionRow } from "../supabase/database.types";
import { type PushPayload, reminderMessage, rescueMessage, TEST_MESSAGE } from "./message";

/** What the browser's PushSubscription.toJSON() sends; validated before it touches the DB. */
export const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1024),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(128),
  }),
});
export type BrowserSubscription = z.infer<typeof subscriptionSchema>;

let configured = false;

function configure(): void {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    throw new Error("Nedostaju NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY ili VAPID_SUBJECT.");
  }
  setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

export async function savePushSubscription(userId: string, sub: BrowserSubscription): Promise<void> {
  // The endpoint is unique per browser: re-subscribing (or another account on the same device) takes it over.
  ensureOk(
    await supabaseAdmin()
      .from("push_subscriptions")
      .upsert(
        { user_id: userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        { onConflict: "endpoint" },
      ),
    "save push subscription",
  );
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  ensureOk(
    await supabaseAdmin().from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint),
    "remove push subscription",
  );
}

export async function removeAllPushSubscriptions(userId: string): Promise<void> {
  ensureOk(await supabaseAdmin().from("push_subscriptions").delete().eq("user_id", userId), "remove push subscriptions");
}

type Delivery = "sent" | "gone" | "failed";

/** Sends one notification; a subscription the push service no longer knows is deleted. */
async function deliver(row: PushSubscriptionRow, payload: PushPayload): Promise<Delivery> {
  configure();
  try {
    await sendNotification(
      { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 4, urgency: "normal", topic: payload.tag },
    );
    return "sent";
  } catch (error) {
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
      await supabaseAdmin().from("push_subscriptions").delete().eq("id", row.id);
      return "gone";
    }
    console.error("push delivery failed", error);
    return "failed";
  }
}

/** The "Pošalji probnu obavijest" button: every device of the player. */
export async function sendTestPush(userId: string): Promise<number> {
  const rows = ensure(
    await supabaseAdmin().from("push_subscriptions").select("*").eq("user_id", userId),
    "load push subscriptions",
  );
  const results = await Promise.all(rows.map((row) => deliver(row, TEST_MESSAGE)));
  return results.filter((r) => r === "sent").length;
}

export interface ReminderRun {
  readonly day: string;
  readonly skipped?: "no_set";
  readonly players: number;
  readonly sent: number;
  readonly gone: number;
  readonly failed: number;
}

/**
 * The evening cron: remind everyone with a subscription who hasn't finished today's match.
 * last_sent_on makes a second run on the same day a no-op.
 */
export async function sendDailyReminders(): Promise<ReminderRun> {
  const db = supabaseAdmin();
  const day = gameDay();
  if (!isSetComplete(await loadCategories(db, day))) return { day, skipped: "no_set", players: 0, sent: 0, gone: 0, failed: 0 };

  const rows = ensure(
    await db.from("push_subscriptions").select("*").or(`last_sent_on.is.null,last_sent_on.lt.${day}`),
    "load due subscriptions",
  );
  const userIds = [...new Set(rows.map((r) => r.user_id))];
  if (userIds.length === 0) return { day, players: 0, sent: 0, gone: 0, failed: 0 };

  const [finishedRows, memberRows] = await Promise.all([
    db.from("matches").select("user_id").eq("day", day).eq("status", "finished").in("user_id", userIds),
    db.from("league_members").select("user_id").in("user_id", userIds),
  ]);
  const finished = new Set(ensure(finishedRows, "load finished matches").map((r) => r.user_id));
  const inLeague = new Set(ensure(memberRows, "load league members").map((r) => r.user_id));

  const due = userIds.filter((id) => !finished.has(id));
  const tally = { sent: 0, gone: 0, failed: 0 };

  for (const userId of due) {
    const profile = await loadProfile(userId);
    const payload = reminderMessage({
      streak: profile?.streak ?? 0,
      streakProtected: profile?.streakProtected ?? false,
      shieldedYesterday: profile?.shieldedYesterday ?? false,
      inLeague: inLeague.has(userId),
    });
    const mine = rows.filter((r) => r.user_id === userId);
    const results = await Promise.all(mine.map((row) => deliver(row, payload)));
    for (const r of results) tally[r] += 1;
    const sentIds = mine.filter((_, i) => results[i] === "sent").map((r) => r.id);
    if (sentIds.length > 0) {
      ensureOk(await db.from("push_subscriptions").update({ last_sent_on: day }).in("id", sentIds), "mark reminder sent");
    }
  }

  return { day, players: due.length, ...tally };
}

/**
 * The morning cron: players whose missed day yesterday was forgiven by the streak shield learn
 * that the streak is still alive, and that today decides it. last_rescue_on dedupes per day.
 */
export async function sendStreakRescues(): Promise<ReminderRun> {
  const db = supabaseAdmin();
  const day = gameDay();
  if (!isSetComplete(await loadCategories(db, day))) return { day, skipped: "no_set", players: 0, sent: 0, gone: 0, failed: 0 };

  const rows = ensure(
    await db.from("push_subscriptions").select("*").or(`last_rescue_on.is.null,last_rescue_on.lt.${day}`),
    "load due subscriptions",
  );
  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const tally = { sent: 0, gone: 0, failed: 0 };
  let players = 0;

  for (const userId of userIds) {
    const profile = await loadProfile(userId);
    if (!profile || profile.playedToday || !profile.shieldedYesterday || profile.streak === 0) continue;
    players += 1;
    const payload = rescueMessage(profile.streak);
    const mine = rows.filter((r) => r.user_id === userId);
    const results = await Promise.all(mine.map((row) => deliver(row, payload)));
    for (const r of results) tally[r] += 1;
    const sentIds = mine.filter((_, i) => results[i] === "sent").map((r) => r.id);
    if (sentIds.length > 0) {
      ensureOk(await db.from("push_subscriptions").update({ last_rescue_on: day }).in("id", sentIds), "mark rescue sent");
    }
  }

  return { day, players, ...tally };
}

/**
 * League activity (chat, reactions): every device of the given players. Best effort, never throws:
 * it runs after the response and a failed push must not surface anywhere.
 */
export async function sendToUsers(userIds: readonly string[], payload: PushPayload): Promise<number> {
  if (userIds.length === 0) return 0;
  try {
    const rows = ensure(
      await supabaseAdmin().from("push_subscriptions").select("*").in("user_id", [...userIds]),
      "load push subscriptions",
    );
    const results = await Promise.all(rows.map((row) => deliver(row, payload)));
    return results.filter((r) => r === "sent").length;
  } catch (error) {
    console.error("league push failed", error);
    return 0;
  }
}
