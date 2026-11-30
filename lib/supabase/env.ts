import { z } from "zod";

const publicSchema = z.object({
  url: z.url(),
  publishableKey: z.string().min(1),
  siteUrl: z.url(),
});

export interface PublicEnv {
  readonly url: string;
  readonly publishableKey: string;
  readonly siteUrl: string;
}

let cached: PublicEnv | undefined;

/** Read lazily so a missing variable fails the request with a clear message, not the build. */
export function publicEnv(): PublicEnv {
  if (cached) return cached;
  const parsed = publicSchema.safeParse({
    // NEXT_PUBLIC_* must be referenced literally so Next.js can inline them.
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
  if (!parsed.success) {
    throw new Error(
      "Nedostaju NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ili NEXT_PUBLIC_SITE_URL (vidi .env.example).",
    );
  }
  cached = parsed.data;
  return cached;
}
