"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { createLeague, joinLeague, startSeason } from "@/lib/league/service";

export interface LeagueFormState {
  readonly error?: string;
}

const createSchema = z.object({
  name: z.string().trim().min(3, "Ime lige mora imati barem 3 znaka.").max(40, "Ime lige može imati najviše 40 znakova."),
  absenceRule: z.enum(["strict", "lenient"]),
});

const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, "Kod ima 6 znakova."),
});

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof AppError) return error.message;
  console.error(error);
  return fallback;
}

export async function createLeagueAction(_prev: LeagueFormState, formData: FormData): Promise<LeagueFormState> {
  const user = await requireUser();
  const parsed = createSchema.safeParse({ name: formData.get("name"), absenceRule: formData.get("absenceRule") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Provjeri podatke." };

  let leagueId: string;
  try {
    leagueId = await createLeague(user.id, parsed.data.name, parsed.data.absenceRule);
  } catch (error) {
    return { error: messageFor(error, "Liga nije napravljena. Pokušaj ponovno.") };
  }
  redirect(`/lige/${leagueId}`);
}

export async function joinLeagueAction(_prev: LeagueFormState, formData: FormData): Promise<LeagueFormState> {
  const user = await requireUser();
  const parsed = joinSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Provjeri kod." };

  let leagueId: string;
  try {
    leagueId = await joinLeague(user.id, parsed.data.code);
  } catch (error) {
    return { error: messageFor(error, "Pridruživanje nije uspjelo. Pokušaj ponovno.") };
  }
  redirect(`/lige/${leagueId}`);
}

export async function startSeasonAction(_prev: LeagueFormState, formData: FormData): Promise<LeagueFormState> {
  const user = await requireUser();
  const leagueId = z.uuid().safeParse(formData.get("leagueId"));
  if (!leagueId.success) return { error: "Neispravna liga." };

  try {
    await startSeason(user.id, leagueId.data);
  } catch (error) {
    return { error: messageFor(error, "Sezona nije pokrenuta. Pokušaj ponovno.") };
  }
  revalidatePath(`/lige/${leagueId.data}`);
  return {};
}
