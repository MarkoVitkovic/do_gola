"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/supabase/env";

export interface AuthFormState {
  readonly error?: string;
  readonly notice?: string;
}

/** Only same-site relative paths, so ?next= can't become an open redirect. */
function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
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

const passwordChange = z
  .object({
    current: z.string().min(1, "Upiši trenutnu lozinku."),
    next: z.string().min(8, "Nova lozinka mora imati barem 8 znakova.").max(72, "Nova lozinka je preduga."),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "Nove lozinke se ne podudaraju." })
  .refine((v) => v.next !== v.current, { message: "Nova lozinka mora biti drugačija od trenutne." });

/**
 * Changes the signed-in user's password without an email round-trip. The current password is
 * re-checked first, so a hijacked or forgotten-open session alone can't lock the owner out.
 */
export async function changePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = passwordChange.safeParse({
    current: formData.get("current"),
    next: formData.get("next"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const email = userData.user?.email;
  if (userError || !email) return { error: "Sesija je istekla. Prijavi se ponovno." };

  // Verify on a throwaway client so the cookie session is untouched, then revoke that check session.
  const env = publicEnv();
  const check = createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const verified = await check.auth.signInWithPassword({ email, password: parsed.data.current });
  if (verified.error) return { error: "Trenutna lozinka nije točna." };
  await check.auth.signOut({ scope: "local" });

  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) {
    if (error.code === "weak_password") return { error: "Nova lozinka je preslaba." };
    if (error.code === "same_password") return { error: "Nova lozinka mora biti drugačija od trenutne." };
    return { error: "Promjena lozinke nije uspjela. Pokušaj ponovno." };
  }
  return { notice: "Lozinka je promijenjena." };
}

const forgotten = z
  .object({
    email: z.email("Upiši ispravnu email adresu.").transform((e) => e.trim().toLowerCase()),
    password: z.string().min(8, "Lozinka mora imati barem 8 znakova.").max(72, "Lozinka je preduga."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Lozinke se ne podudaraju." });

async function findUserIdByEmail(email: string): Promise<string | null> {
  const db = supabaseAdmin();
  for (let page = 1; ; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 1000) return null;
  }
}

/**
 * Forgotten password, set directly from the login page with NO identity check (owner's decision,
 * until a real SMTP enables emailed reset links). Anyone who knows an email can take that account.
 */
export async function resetForgottenPassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = forgotten.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  try {
    const id = await findUserIdByEmail(parsed.data.email);
    if (!id) return { error: "Nema računa s tim emailom." };
    const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { password: parsed.data.password });
    if (error) return { error: error.code === "weak_password" ? "Lozinka je preslaba." : "Promjena nije uspjela." };
  } catch (error) {
    console.error("forgotten password reset failed", error);
    return { error: "Promjena nije uspjela. Pokušaj ponovno." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) return { notice: "Lozinka je promijenjena. Prijavi se novom lozinkom." };
  redirect(safeNext(formData.get("next")));
}
