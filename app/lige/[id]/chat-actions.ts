"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { gameDay } from "@/lib/day";
import { AppError } from "@/lib/errors";
import { markLeagueSeen, notifyLeagueMessage, notifyReaction } from "@/lib/league/activity";
import { type ChatPage, deleteMessage, listMessages, postMessage, toggleReaction } from "@/lib/league/chat";
import { type ChatMessage, MESSAGE_MAX, REACTIONS } from "@/lib/league/chat-core";

export type ChatResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

const id = z.uuid();
const timestamp = z.iso.datetime({ offset: true });

/** Pushes run after the response; a failure there is logged, never shown to the sender. */
function later(task: () => Promise<void>): void {
  after(async () => {
    try {
      await task();
    } catch (error) {
      console.error("league notification failed", error);
    }
  });
}

function failure(error: unknown, fallback: string): { ok: false; error: string } {
  if (error instanceof AppError) return { ok: false, error: error.message };
  console.error(error);
  return { ok: false, error: fallback };
}

export async function fetchMessagesAction(
  leagueId: string,
  opts: { readonly after?: string; readonly before?: string },
): Promise<ChatResult<ChatPage>> {
  const user = await requireUser();
  const parsed = z
    .object({ leagueId: id, after: timestamp.optional(), before: timestamp.optional() })
    .safeParse({ leagueId, ...opts });
  if (!parsed.success) return { ok: false, error: "Neispravan zahtjev." };
  try {
    const page = await listMessages(user.id, parsed.data.leagueId, { after: parsed.data.after, before: parsed.data.before });
    // The chat only polls while the tab is visible, so a poll means the player is reading it.
    if (!parsed.data.before) await markLeagueSeen(user.id, parsed.data.leagueId);
    return { ok: true, value: page };
  } catch (error) {
    return failure(error, "Poruke se nisu učitale.");
  }
}

export async function postMessageAction(leagueId: string, body: string, spoiler: boolean): Promise<ChatResult<ChatMessage>> {
  const user = await requireUser();
  const parsed = z
    .object({ leagueId: id, body: z.string().max(MESSAGE_MAX * 2), spoiler: z.boolean() })
    .safeParse({ leagueId, body, spoiler });
  if (!parsed.success) return { ok: false, error: `Poruka može imati najviše ${MESSAGE_MAX} znakova.` };
  try {
    const message = await postMessage(user.id, parsed.data.leagueId, parsed.data.body, parsed.data.spoiler);
    later(() => notifyLeagueMessage(parsed.data.leagueId, message));
    return { ok: true, value: message };
  } catch (error) {
    return failure(error, "Poruka nije poslana. Pokušaj ponovno.");
  }
}

export async function deleteMessageAction(messageId: string): Promise<ChatResult<null>> {
  const user = await requireUser();
  if (!id.safeParse(messageId).success) return { ok: false, error: "Neispravan zahtjev." };
  try {
    await deleteMessage(user.id, messageId);
    return { ok: true, value: null };
  } catch (error) {
    return failure(error, "Poruka nije obrisana.");
  }
}

export async function toggleReactionAction(leagueId: string, fixtureId: string, emoji: string): Promise<ChatResult<null>> {
  const user = await requireUser();
  const parsed = z.object({ leagueId: id, fixtureId: id, emoji: z.enum(REACTIONS) }).safeParse({ leagueId, fixtureId, emoji });
  if (!parsed.success) return { ok: false, error: "Neispravan zahtjev." };
  try {
    const today = gameDay();
    const added = await toggleReaction(user.id, parsed.data.fixtureId, parsed.data.emoji, today);
    if (added) later(() => notifyReaction(parsed.data.fixtureId, user.id, parsed.data.emoji, today));
  } catch (error) {
    return failure(error, "Reakcija nije spremljena.");
  }
  // Both the league page and the past-day page show reactions.
  revalidatePath(`/lige/${parsed.data.leagueId}`, "layout");
  return { ok: true, value: null };
}
