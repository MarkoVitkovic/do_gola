"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { loadGame, submitAnswer } from "@/lib/game/service";
import { REPORT_NOTE_MAX, reportAnswer } from "@/lib/reports/service";
import type { GameView, SubmitResult } from "@/lib/game/view";

const submitSchema = z.object({
  slot: z.number().int().min(1).max(10),
  answer: z.string().max(80),
});

const reportSchema = z.object({
  slot: z.number().int().min(1).max(10),
  note: z.string().trim().max(REPORT_NOTE_MAX),
});

export type ReportResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

export async function reportAnswerAction(input: unknown): Promise<ReportResult> {
  const user = await requireUser();
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: `Objašnjenje može imati najviše ${REPORT_NOTE_MAX} znakova.` };

  try {
    await reportAnswer(user.id, parsed.data.slot, parsed.data.note || null);
    return { ok: true };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, error: error.message };
    console.error("reportAnswer failed", error);
    return { ok: false, error: "Prijava nije spremljena. Pokušaj ponovno." };
  }
}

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
