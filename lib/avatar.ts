import "server-only";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase/admin";

const BUCKET = "avatars";

/** Every file the player has uploaded, as bucket paths. */
async function storedFiles(userId: string): Promise<string[]> {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).list(userId, { limit: 100 });
  if (error) throw new Error(`list avatars: ${error.message}`);
  return data.map((f) => `${userId}/${f.name}`);
}

async function removeFiles(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabaseAdmin().storage.from(BUCKET).remove([...paths]);
  // Leftover files only cost storage; the profile already points at the right picture.
  if (error) console.error("remove old avatars failed", error);
}

/**
 * Stores an already re-encoded WebP and points the profile at it. Each upload gets a new
 * path, so browsers and CDNs never show a cached older picture; the older files are removed.
 */
export async function saveAvatar(userId: string, webp: Buffer): Promise<string> {
  const db = supabaseAdmin();
  const previous = await storedFiles(userId);
  const path = `${userId}/${randomUUID()}.webp`;

  const upload = await db.storage.from(BUCKET).upload(path, webp, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (upload.error) throw new Error(`upload avatar: ${upload.error.message}`);

  const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await db.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (error) {
    await removeFiles([path]);
    throw new Error(`save avatar url: ${error.message}`);
  }

  await removeFiles(previous);
  return url;
}

/** Back to coloured initials (also drops a picture that came from Google). */
export async function clearAvatar(userId: string): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("profiles").update({ avatar_url: null }).eq("id", userId);
  if (error) throw new Error(`clear avatar: ${error.message}`);
  await removeFiles(await storedFiles(userId));
}
