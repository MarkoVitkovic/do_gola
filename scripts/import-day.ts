/**
 * Uvoz dnevnog seta: npm run import-day -- <putanja.json> [YYYY-MM-DD]
 * Datum iz argumenta ima prednost pred "day" u datoteci (korisno za testiranje).
 * Set se ne može zamijeniti nakon što je netko odigrao taj dan.
 */
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isIsoDay } from "../lib/day";
import { normalizeAnswer } from "../lib/game/matching";
import type { Database } from "../lib/supabase/database.types";

const answerSchema = z.object({
  label: z.string().trim().min(1),
  aliases: z.array(z.string().trim().min(1)).default([]),
  prior: z.number().gt(0).lte(1).optional(),
});

const daySchema = z.object({
  day: z.string().refine(isIsoDay, "day mora biti YYYY-MM-DD").optional(),
  categories: z
    .array(
      z.object({
        slot: z.number().int().min(1).max(10),
        prompt: z.string().trim().min(3).max(140),
        answers: z.array(answerSchema).min(5, "Kategorija treba barem 5 točnih odgovora"),
      }),
    )
    .length(10, "Set mora imati točno 10 kategorija (8 + 2 za nadoknadu)"),
});

async function main(): Promise<void> {
  const [file, dayArg] = process.argv.slice(2);
  if (!file) throw new Error("Upotreba: npm run import-day -- <putanja.json> [YYYY-MM-DD]");

  const parsed = daySchema.parse(JSON.parse(await readFile(file, "utf8")));
  const day = dayArg ?? parsed.day;
  if (!day || !isIsoDay(day)) throw new Error("Nedostaje ispravan datum (u datoteci ili kao argument).");

  const slots = new Set(parsed.categories.map((c) => c.slot));
  if (slots.size !== 10) throw new Error("Slotovi 1–10 moraju se pojaviti točno jednom.");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Nedostaju NEXT_PUBLIC_SUPABASE_URL i SUPABASE_SECRET_KEY u .env.local");
  const db = createClient<Database>(url, key, { auth: { persistSession: false } });

  const played = await db.from("matches").select("id", { count: "exact", head: true }).eq("day", day);
  if (played.error) throw new Error(played.error.message);
  if ((played.count ?? 0) > 0) throw new Error(`Za ${day} već postoje utakmice; set se više ne može mijenjati.`);

  const removed = await db.from("categories").delete().eq("day", day);
  if (removed.error) throw new Error(removed.error.message);

  for (const category of parsed.categories) {
    const inserted = await db
      .from("categories")
      .insert({ day, slot: category.slot, prompt: category.prompt })
      .select("id")
      .single();
    if (inserted.error) throw new Error(inserted.error.message);

    const rows = category.answers.map((answer) => ({
      category_id: inserted.data.id,
      label: answer.label,
      keys: [...new Set([answer.label, ...answer.aliases].map(normalizeAnswer).filter((k) => k.length > 0))],
      prior_share: answer.prior ?? null,
    }));

    const duplicates = rows.flatMap((r) => r.keys).filter((k, i, all) => all.indexOf(k) !== i);
    if (duplicates.length > 0) {
      throw new Error(`Slot ${category.slot}: isti oblik pripada dvama odgovorima (${[...new Set(duplicates)].join(", ")})`);
    }

    const answers = await db.from("category_answers").insert(rows);
    if (answers.error) throw new Error(answers.error.message);
  }

  // Deliberately prints no prompts or answers, so whoever runs the import can still play.
  console.log(`Uvezen set za ${day}: 10 kategorija.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
