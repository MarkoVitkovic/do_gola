"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { approveReports, isAdmin, REPORT_NOTE_MAX, rejectReports } from "@/lib/reports/service";

export type ReviewState = { readonly message: string; readonly ok: boolean } | null;

const baseSchema = z.object({
  categoryId: z.uuid(),
  normalized: z.string().min(1).max(80),
  reviewerNote: z.string().trim().max(REPORT_NOTE_MAX),
});

const approveSchema = z.discriminatedUnion("mode", [
  baseSchema.extend({
    mode: z.literal("new"),
    label: z.string().trim().min(1, "Upiši naziv odgovora.").max(80),
    prior: z.enum(["rare", "mid", "common"]),
  }),
  baseSchema.extend({ mode: z.literal("alias"), answerId: z.uuid("Odaberi postojeći odgovor.") }),
]);

async function requireAdmin(): Promise<string> {
  const user = await requireUser();
  if (!(await isAdmin(user.id))) throw new AppError("forbidden", "Nemaš ovlasti.");
  return user.id;
}

function fields(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form.entries()) if (typeof value === "string") out[key] = value;
  return out;
}

function failure(error: unknown): ReviewState {
  if (error instanceof AppError) return { ok: false, message: error.message };
  console.error("review failed", error);
  return { ok: false, message: "Nešto je pošlo krivo. Pokušaj ponovno." };
}

export async function reviewAction(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  try {
    const adminId = await requireAdmin();
    const input = fields(form);

    if (input.decision === "reject") {
      const parsed = baseSchema.safeParse(input);
      if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Neispravan unos." };
      const count = await rejectReports(adminId, parsed.data.categoryId, parsed.data.normalized, parsed.data.reviewerNote || null);
      revalidatePath("/admin/prijave");
      return { ok: true, message: `Odbijeno (${count}).` };
    }

    const parsed = approveSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Neispravan unos." };
    const { categoryId, normalized, reviewerNote } = parsed.data;
    const approval =
      parsed.data.mode === "new"
        ? ({ mode: "new", label: parsed.data.label, prior: parsed.data.prior } as const)
        : ({ mode: "alias", answerId: parsed.data.answerId } as const);

    const result = await approveReports(adminId, categoryId, normalized, approval, reviewerNote || null);
    revalidatePath("/admin/prijave");
    return { ok: true, message: `Prihvaćeno (${result.reports}). Preračunato utakmica: ${result.rescored}.` };
  } catch (error) {
    return failure(error);
  }
}
