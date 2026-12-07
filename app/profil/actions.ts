"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface NameFormState {
  readonly error?: string;
  readonly notice?: string;
  readonly name?: string;
}

/** Names the game shows for its own placeholders; players must not be able to pose as them. */
const RESERVED = new Set(["prosječni igrač dana", "bivši igrač", "ti"]);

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
