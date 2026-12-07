"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { clearAvatar, saveAvatar } from "@/lib/avatar";
import { AVATAR_MAX_UPLOAD_BYTES, encodeAvatar } from "@/lib/avatar-image";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface AvatarFormState {
  readonly error?: string;
  readonly notice?: string;
}

/** Uploads a new profile picture; the browser has already cropped and shrunk it. */
export async function uploadAvatar(_prev: AvatarFormState, formData: FormData): Promise<AvatarFormState> {
  const user = await getSessionUser();
  if (!user) return { error: "Sesija je istekla. Prijavi se ponovno." };

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { error: "Odaberi sliku." };
  if (file.size > AVATAR_MAX_UPLOAD_BYTES) return { error: "Slika je prevelika." };

  const webp = await encodeAvatar(new Uint8Array(await file.arrayBuffer()));
  if (!webp) return { error: "To nije slika koju možemo pročitati. Probaj JPG ili PNG." };

  try {
    await saveAvatar(user.id, webp);
  } catch (error) {
    console.error("avatar upload failed", error);
    return { error: "Spremanje slike nije uspjelo. Pokušaj ponovno." };
  }
  revalidatePath("/", "layout");
  return { notice: "Slika je spremljena." };
}

export async function removeAvatar(_prev: AvatarFormState, _formData: FormData): Promise<AvatarFormState> {
  const user = await getSessionUser();
  if (!user) return { error: "Sesija je istekla. Prijavi se ponovno." };
  try {
    await clearAvatar(user.id);
  } catch (error) {
    console.error("avatar removal failed", error);
    return { error: "Brisanje slike nije uspjelo. Pokušaj ponovno." };
  }
  revalidatePath("/", "layout");
  return { notice: "Slika je obrisana." };
}

export interface NameFormState {
  readonly error?: string;
  readonly notice?: string;
  readonly name?: string;
}

/** Names the game shows for its own placeholders; players must not be able to pose as them. */
const RESERVED = new Set(["prosječni igrač dana", "bivši igrač", "obrisani igrač", "ti"]);

const displayName = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Ime mora imati barem 2 znaka.")
      .max(24, "Ime može imati najviše 24 znaka.")
      .refine((s) => !RESERVED.has(s.toLocaleLowerCase("hr")), "To ime je rezervirano."),
  );

/**
 * Renames the signed-in player. Profiles have no update policy (users could otherwise set
 * `is_admin`), so the write goes through the admin client, scoped to the session's own id.
 */
export async function changeDisplayName(_prev: NameFormState, formData: FormData): Promise<NameFormState> {
  const user = await getSessionUser();
  if (!user) return { error: "Sesija je istekla. Prijavi se ponovno." };

  const parsed = displayName.safeParse(formData.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Provjeri ime." };

  const { error } = await supabaseAdmin()
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("id", user.id);
  if (error) {
    console.error("display name update failed", error);
    return { error: "Promjena imena nije uspjela. Pokušaj ponovno." };
  }

  revalidatePath("/", "layout");
  return { notice: "Ime je promijenjeno.", name: parsed.data };
}
