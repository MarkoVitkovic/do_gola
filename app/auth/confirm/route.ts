import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TYPES: readonly EmailOtpType[] = ["recovery", "signup", "email", "email_change", "invite", "magiclink"];

/**
 * Email links that carry a token_hash (custom Supabase email templates). Unlike the PKCE
 * `code` in /auth/callback, this works when the link is opened on a different device or browser.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next");
  const fallback = type === "recovery" ? "/nova-lozinka" : "/";
  const next = nextParam?.startsWith("/") && !nextParam.startsWith("//") ? nextParam : fallback;

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(new URL("/login?error=link", origin));
}
