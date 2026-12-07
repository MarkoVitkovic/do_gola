import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export interface SessionUser {
  readonly id: string;
  readonly email: string | null;
  /** Signed up with email and password; Google-only accounts have none. */
  readonly hasPassword: boolean;
}

function providersOf(claims: Record<string, unknown>): string[] {
  const meta = claims.app_metadata;
  if (typeof meta !== "object" || meta === null) return [];
  const providers = (meta as { providers?: unknown }).providers;
  return Array.isArray(providers) ? providers.filter((p): p is string => typeof p === "string") : [];
}

/** Verifies the JWT signature (getClaims), unlike getSession which trusts the cookie. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  const { sub, email } = data.claims;
  if (typeof sub !== "string") return null;
  return {
    id: sub,
    email: typeof email === "string" ? email : null,
    hasPassword: providersOf(data.claims).includes("email"),
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
