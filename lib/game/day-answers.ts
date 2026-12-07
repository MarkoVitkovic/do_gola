import "server-only";
import { ensure, fetchAll } from "../errors";
import type { AdminClient } from "../supabase/admin";
import { buildAnswerStats, type CategoryInsight } from "./insights";

/**
 * Every category of a PAST day with all correct answers and how many players gave each.
 * Callers must never pass today or a future day: this reveals the answers.
 */
export async function loadDayAnswers(
  db: AdminClient,
  day: string,
  /** The viewer's matched answer label per slot, to highlight their pick. */
  mineBySlot: ReadonlyMap<number, string>,
): Promise<CategoryInsight[]> {
  const categories = ensure(
    await db.from("categories").select("id, slot, prompt").eq("day", day).order("slot"),
    "load day categories",
  );
  if (categories.length === 0) return [];
  const categoryIds = categories.map((c) => c.id);

  const [countRows, answerRows] = await Promise.all([
    db.rpc("day_answer_counts", { p_day: day }),
    fetchAll(
      (lo, hi) =>
        db
          .from("category_answers")
          .select("id, category_id, label, prior_share")
          .in("category_id", categoryIds)
          .order("id")
          .range(lo, hi),
      "load day answers",
    ),
  ]);
  const playersByAnswer = new Map(ensure(countRows, "load answer counts").map((r) => [r.answer_id, r.players]));

  return categories.map((category) => {
    const candidates = answerRows
      .filter((a) => a.category_id === category.id)
      .map((a) => ({ id: a.id, label: a.label, priorShare: a.prior_share }));
    return {
      slot: category.slot,
      prompt: category.prompt,
      ...buildAnswerStats(candidates, playersByAnswer, mineBySlot.get(category.slot) ?? null),
    };
  });
}
