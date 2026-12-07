"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import {
  DEMO_COOKIE,
  DEMO_COOKIE_MAX_AGE,
  decodeDemo,
  type DemoState,
  demoView,
  encodeDemo,
  freshDemo,
  resolveDemoDay,
  submitDemo,
} from "@/lib/game/demo";
import type { GameView, SubmitResult } from "@/lib/game/view";

const submitSchema = z.object({
  slot: z.number().int().min(1).max(10),
  answer: z.string().max(80),
});

async function store(demo: DemoState): Promise<void> {
  (await cookies()).set(DEMO_COOKIE, encodeDemo(demo), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEMO_COOKIE_MAX_AGE,
  });
}

async function current(): Promise<DemoState | null> {
  return decodeDemo((await cookies()).get(DEMO_COOKIE)?.value);
}

/** Starts a fresh demo match; anyone can play, signed in or not. */
export async function startDemoAction(): Promise<GameView> {
  try {
    const day = await resolveDemoDay();
    if (!day) return { status: "no_set", day: "" };
    const { demo, view } = await demoView(freshDemo(day));
    await store(demo);
    return view;
  } catch (error) {
    console.error("startDemo failed", error);
    throw new Error("Demo trenutno nije moguće učitati.");
  }
}

export async function loadDemoAction(): Promise<GameView> {
  try {
    const saved = await current();
    if (!saved) return await startDemoAction();
    const { demo, view } = await demoView(saved);
    await store(demo);
    return view;
  } catch (error) {
    console.error("loadDemo failed", error);
    throw new Error("Demo trenutno nije moguće učitati.");
  }
}

export async function submitDemoAction(input: unknown): Promise<SubmitResult> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) throw new Error("Neispravan odgovor.");
  const saved = await current();
  if (!saved) return { move: null, state: null };

  try {
    const { demo, result } = await submitDemo(saved, parsed.data.slot, parsed.data.answer);
    await store(demo);
    return result;
  } catch (error) {
    console.error("submitDemo failed", error);
    throw new Error("Odgovor nije poslan. Pokušaj ponovno.");
  }
}
