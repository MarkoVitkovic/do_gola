"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteAccount } from "@/lib/account";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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
/** Checks a password on a throwaway client so the cookie session is untouched, then revokes that check session. */
async function passwordMatches(email: string, password: string): Promise<boolean> {
  const env = publicEnv();
  const check = createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const verified = await check.auth.signInWithPassword({ email, password });
  if (verified.error) return false;
  await check.auth.signOut({ scope: "local" });
  return true;
}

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

  if (!(await passwordMatches(email, parsed.data.current))) return { error: "Trenutna lozinka nije točna." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) {
    if (error.code === "weak_password") return { error: "Nova lozinka je preslaba." };
    if (error.code === "same_password") return { error: "Nova lozinka mora biti drugačija od trenutne." };
    return { error: "Promjena lozinke nije uspjela. Pokušaj ponovno." };
  }
  return { notice: "Lozinka je promijenjena." };
}

const resetRequest = z.object({ email: z.email("Upiši ispravnu email adresu.") });

/** Sends a password-reset link. The answer is the same whether or not the account exists. */
export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = resetRequest.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl("/nova-lozinka"),
  });
  if (error?.status === 429) return { error: "Previše zahtjeva. Pokušaj ponovno za nekoliko minuta." };
  if (error) console.error("password reset email failed", error);
  return { notice: "Ako račun s tim emailom postoji, poslali smo ti link za novu lozinku. Provjeri i spam." };
}

const newPassword = z
  .object({
    password: z.string().min(8, "Lozinka mora imati barem 8 znakova.").max(72, "Lozinka je preduga."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Lozinke se ne podudaraju." });

/** Second step of the reset: the link signed the user in, now they pick the new password. */
export async function setNewPassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = newPassword.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Link je istekao. Zatraži novi na stranici za prijavu." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { error: "Lozinka je preslaba." };
    if (error.code === "same_password") return { error: "Nova lozinka mora biti drugačija od stare." };
    return { error: "Promjena nije uspjela. Pokušaj ponovno." };
  }
  redirect("/");
}

const accountDeletion = z.object({
  secret: z.string().trim().min(1, "Upiši lozinku ili email."),
  confirm: z.literal("on", { error: "Potvrdi da razumiješ da se brisanje ne može poništiti." }),
});

/**
 * Deletes the signed-in account, then signs out. Accounts with a password confirm with it;
 * Google-only accounts have none, so they confirm by typing their email address.
 */
export async function deleteMyAccount(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = accountDeletion.safeParse({ secret: formData.get("secret"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;
  if (userError || !user?.email) return { error: "Sesija je istekla. Prijavi se ponovno." };

  const providers: unknown = user.app_metadata.providers;
  const hasPassword = Array.isArray(providers) && providers.includes("email");
  if (hasPassword) {
    if (!(await passwordMatches(user.email, parsed.data.secret))) return { error: "Lozinka nije točna." };
  } else if (parsed.data.secret.toLowerCase() !== user.email.toLowerCase()) {
    return { error: "Email se ne podudara s tvojim računom." };
  }

  try {
    await deleteAccount(user.id);
  } catch (error) {
    console.error("account deletion failed", error);
    return { error: "Brisanje računa nije uspjelo. Pokušaj ponovno ili nam se javi emailom." };
  }
  // The auth user is gone; clearing the cookies locally is all that is left.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?obrisan=1");
}
