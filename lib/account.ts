import "server-only";
import { deleteChatData } from "./league/chat";
import { clearAvatar } from "./avatar";
import { ensureOk } from "./errors";
import { leaveAllLeagues } from "./league/service";
import { removeAllPushSubscriptions } from "./push/service";
import { supabaseAdmin } from "./supabase/admin";

export const DELETED_PLAYER_NAME = "Obrisani igrač";

/**
 * Deletes an account by anonymising it. Personal data goes: email, password and Google link
 * (Supabase soft delete obfuscates the auth row and drops its identities), name, picture and
 * answer reports. Played matches stay under "Obrisani igrač" so the day's answer percentages,
 * the daily average player and other players' league results don't change retroactively.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const db = supabaseAdmin();

  await deleteChatData(userId);
  await leaveAllLeagues(userId);
  ensureOk(await db.from("answer_reports").delete().eq("user_id", userId), "delete reports");
  await clearAvatar(userId);
  await removeAllPushSubscriptions(userId);
  ensureOk(
    await db
      .from("profiles")
      .update({ display_name: DELETED_PLAYER_NAME, avatar_url: null, is_admin: false })
      .eq("id", userId),
    "anonymise profile",
  );

  const { error } = await db.auth.admin.deleteUser(userId, true);
  if (error) throw new Error(`delete auth user: ${error.message}`);
}
