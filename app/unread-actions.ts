"use server";

import { getSessionUser } from "@/lib/auth";
import { loadUnread, unreadTotal } from "@/lib/league/activity";

/** Unread league activity for the nav dot; 0 when signed out or on any error. */
export async function unreadCountAction(): Promise<number> {
  const user = await getSessionUser();
  if (!user) return 0;
  try {
    return unreadTotal(await loadUnread(user.id));
  } catch (error) {
    console.error("unread count failed", error);
    return 0;
  }
}
