import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { publicEnv } from "./env";

export type AdminClient = SupabaseClient<Database>;

let client: AdminClient | undefined;

/**
 * Bypasses RLS. Only used after the caller's identity has been verified,
 * and the only way category prompts and answers are ever read.
 */
export function supabaseAdmin(): AdminClient {
  if (client) return client;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error("Nedostaje SUPABASE_SECRET_KEY (vidi .env.example).");

  client = createClient<Database>(publicEnv().url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: uncachedFetch },
  });
  return client;
}

/**
 * Next.js memoizes identical GET fetches within one server render, so a read
 * after a write in the same render (e.g. create match, then load it) would
 * return the stale pre-write response. A fresh AbortSignal opts out of
 * memoization; no-store opts out of the data cache.
 */
const uncachedFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    cache: "no-store",
    signal: init?.signal ?? new AbortController().signal,
  });
