"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { loadGame, submitAnswer } from "@/lib/game/service";
import type { GameView, SubmitResult } from "@/lib/game/view";

const submitSchema = z.object({
  slot: z.number().int().min(1).max(10),
  answer: z.string().max(80),
});

export async function loadGameAction(): Promise<GameView> {
  const user = await requireUser();
  try {
    return await loadGame(user.id);
  } catch (error) {
    console.error("loadGame failed", error);
    throw new Error("Igru trenutno nije moguće učitati.");
  }
}

export async function submitAnswerAction(input: unknown): Promise<SubmitResult> {
  const user = await requireUser();
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) throw new Error("Neispravan odgovor.");

  try {
    return await submitAnswer(user.id, parsed.data.slot, parsed.data.answer);
  } catch (error) {
    console.error("submitAnswer failed", error);
    throw new Error("Odgovor nije spremljen. Pokušaj ponovno.");
  }
}
