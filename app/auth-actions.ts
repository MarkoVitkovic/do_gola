"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/supabase/env";

export interface AuthFormState {
  readonly error?: string;
  readonly notice?: string;
}

/** Only same-site relative paths, so ?next= can't become an open redirect. */
function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/igra";
}

function callbackUrl(next: string): string {
  return `${publicEnv().siteUrl}/auth/callback?next=${encodeURIComponent(next)}`;
}

const credentials = z.object({
  email: z.email("Upiši ispravnu email adresu."),
  password: z.string().min(8, "Lozinka mora imati barem 8 znakova.").max(72),
});

const registration = credentials.extend({
  displayName: z
    .string()
    .trim()
    .min(2, "Ime mora imati barem 2 znaka.")
    .max(24, "Ime može imati najviše 24 znaka."),
});

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Provjeri podatke.";
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(safeNext(formData.get("next"))) },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signInWithEmail(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = credentials.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error:
        error.code === "email_not_confirmed"
          ? "Prvo potvrdi email adresu preko linka koji smo ti poslali."
          : "Pogrešan email ili lozinka.",
    };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUpWithEmail(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = registration.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: callbackUrl(safeNext(formData.get("next"))),
    },
  });
  if (error) {
    return { error: error.code === "weak_password" ? "Lozinka je preslaba." : "Registracija nije uspjela. Pokušaj ponovno." };
  }
  // With email confirmation enabled there is no session yet.
  if (!data.session) return { notice: "Poslali smo ti email. Potvrdi adresu pa se prijavi." };
  redirect(safeNext(formData.get("next")));
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}
