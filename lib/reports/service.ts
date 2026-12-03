import "server-only";
import { gameDay } from "../day";
import { AppError, ensure, ensureMaybe, ensureOk } from "../errors";
import { matchAnswer, normalizeAnswer } from "../game/matching";
import { smoothedShare } from "../game/rarity";
import { type Override, rescoreMatch } from "../game/rescore";
import type { AdminClient } from "../supabase/admin";
import { supabaseAdmin } from "../supabase/admin";
import type { ReportState } from "../game/view";
import type { ReportStatus } from "../supabase/database.types";

export const REPORT_NOTE_MAX = 300;

/** Prior for answers added through reports: they were missed by the curator, so assume rare. */
export const REPORTED_ANSWER_PRIORS = { rare: 0.002, mid: 0.01, common: 0.05 } as const;
export type PriorLevel = keyof typeof REPORTED_ANSWER_PRIORS;

/** Table missing (migration 0005 not run yet): reports are simply unavailable. */
function isMissingTable(error: { readonly code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

// ---------------------------------------------------------------------------
// Player side
// ---------------------------------------------------------------------------

export type { ReportState } from "../game/view";

/** Report status per slot of a match; slots that can't be reported are absent. */
export async function loadReportStates(db: AdminClient, matchId: string): Promise<Record<number, ReportState>> {
  const [moves, reports] = await Promise.all([
    db.from("moves").select("slot, raw_answer, answer_id").eq("match_id", matchId).not("answered_at", "is", null),
    db.from("answer_reports").select("slot, status").eq("match_id", matchId),
  ]);
  if (isMissingTable(reports.error)) return {};
  const byslot = new Map(ensure(reports, "load reports").map((r) => [r.slot, r.status]));

  const states: Record<number, ReportState> = {};
  for (const move of ensure(moves, "load moves for reports")) {
    // Only a typed answer that was judged wrong can be reported; timeouts have nothing to report.
    const reportable = move.raw_answer !== null && move.answer_id === null;
    const status = byslot.get(move.slot);
    if (status) states[move.slot] = status;
    else if (reportable) states[move.slot] = "none";
  }
  return states;
}

export async function reportAnswer(userId: string, slot: number, note: string | null): Promise<ReportStatus> {
  const db = supabaseAdmin();
  const match = ensureMaybe(
    await db.from("matches").select("id, status").eq("user_id", userId).eq("day", gameDay()).maybeSingle(),
    "load match",
  );
  if (!match || match.status !== "finished") throw new AppError("not_finished", "Prijava je moguća nakon utakmice.");

  const move = ensureMaybe(
    await db
      .from("moves")
      .select("category_id, raw_answer, answer_id")
      .eq("match_id", match.id)
      .eq("slot", slot)
      .maybeSingle(),
    "load move",
  );
  if (!move || move.raw_answer === null || move.answer_id !== null) {
    throw new AppError("not_reportable", "Ovaj odgovor se ne može prijaviti.");
  }

  const normalized = normalizeAnswer(move.raw_answer);
  if (!normalized) throw new AppError("not_reportable", "Ovaj odgovor se ne može prijaviti.");

  const inserted = await db.from("answer_reports").insert({
    user_id: userId,
    match_id: match.id,
    category_id: move.category_id,
    slot,
    raw_answer: move.raw_answer,
    normalized,
    note,
  });
  // 23505: already reported (double click, second tab). Not an error for the player.
  if (inserted.error && inserted.error.code !== "23505") ensureOk(inserted, "insert report");
  return "pending";
}

export interface MyReport {
  readonly id: string;
  readonly day: string;
  readonly prompt: string;
  readonly rawAnswer: string;
  readonly status: ReportStatus;
  readonly reviewerNote: string | null;
  readonly createdAt: string;
}

export async function listMyReports(userId: string, limit = 20): Promise<MyReport[]> {
  const db = supabaseAdmin();
  const result = await db
    .from("answer_reports")
    .select("id, category_id, raw_answer, status, reviewer_note, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (isMissingTable(result.error)) return [];
  const rows = ensure(result, "load my reports");
  if (rows.length === 0) return [];

  // Prompts only: the player finished these days, and the answer list stays out of it.
  const categories = ensure(
    await db
      .from("categories")
      .select("id, day, prompt")
      .in(
        "id",
        rows.map((r) => r.category_id),
      ),
    "load report categories",
  );
  const byId = new Map(categories.map((c) => [c.id, c]));

  return rows.map((r) => ({
    id: r.id,
    day: byId.get(r.category_id)?.day ?? "",
    prompt: byId.get(r.category_id)?.prompt ?? "",
    rawAnswer: r.raw_answer,
    status: r.status,
    reviewerNote: r.reviewer_note,
    createdAt: r.created_at,
  }));
}

// ---------------------------------------------------------------------------
// Admin side
// ---------------------------------------------------------------------------

export async function isAdmin(userId: string): Promise<boolean> {
  const db = supabaseAdmin();
  // "*" so this keeps working (as false) before migration 0005 adds the column.
  const row = ensureMaybe(await db.from("profiles").select("*").eq("id", userId).maybeSingle(), "load admin flag");
  return row?.is_admin === true;
}

/**
 * The admin is also a player: a day's answers stay hidden from them until they've finished that
 * day's match (or the day is over).
 */
async function reviewableDays(db: AdminClient, adminId: string, days: readonly string[]): Promise<Set<string>> {
  const today = gameDay();
  const open = new Set(days.filter((d) => d < today));
  if (days.includes(today)) {
    const mine = ensureMaybe(
      await db.from("matches").select("status").eq("user_id", adminId).eq("day", today).maybeSingle(),
      "load admin match",
    );
    if (mine?.status === "finished") open.add(today);
  }
  return open;
}

export interface ReportGroup {
  readonly categoryId: string;
  readonly normalized: string;
  readonly day: string;
  readonly slot: number;
  readonly prompt: string;
  /** Distinct spellings players typed. */
  readonly variants: readonly string[];
  readonly reports: number;
  readonly notes: readonly string[];
  readonly firstAt: string;
  readonly answers: readonly { readonly id: string; readonly label: string }[];
}

export interface PendingReports {
  readonly groups: readonly ReportGroup[];
  /** Pending reports for today that stay hidden until the admin has played. */
  readonly hidden: number;
}

export async function listPendingReports(adminId: string): Promise<PendingReports> {
  const db = supabaseAdmin();
  const pending = ensure(
    await db
      .from("answer_reports")
      .select("category_id, normalized, raw_answer, note, created_at")
      .eq("status", "pending")
      .order("created_at")
      .limit(500),
    "load pending reports",
  );
  if (pending.length === 0) return { groups: [], hidden: 0 };

  const categoryIds = [...new Set(pending.map((r) => r.category_id))];
  const categories = ensure(
    await db.from("categories").select("id, day, slot, prompt").in("id", categoryIds),
    "load report categories",
  );
  const open = await reviewableDays(
    db,
    adminId,
    categories.map((c) => c.day),
  );
  const visible = new Map(categories.filter((c) => open.has(c.day)).map((c) => [c.id, c]));

  const answers = visible.size
    ? ensure(
        await db
          .from("category_answers")
          .select("id, label, category_id")
          .in("category_id", [...visible.keys()])
          .order("label"),
        "load answers for review",
      )
    : [];

  const groups = new Map<string, { base: Omit<ReportGroup, "variants" | "notes" | "reports">; variants: Set<string>; notes: string[]; reports: number }>();
  let hidden = 0;
  for (const r of pending) {
    const category = visible.get(r.category_id);
    if (!category) {
      hidden += 1;
      continue;
    }
    const key = `${r.category_id}|${r.normalized}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        base: {
          categoryId: r.category_id,
          normalized: r.normalized,
          day: category.day,
          slot: category.slot,
          prompt: category.prompt,
          firstAt: r.created_at,
          answers: answers.filter((a) => a.category_id === r.category_id).map(({ id, label }) => ({ id, label })),
        },
        variants: new Set(),
        notes: [],
        reports: 0,
      };
      groups.set(key, group);
    }
    group.variants.add(r.raw_answer);
    if (r.note) group.notes.push(r.note);
    group.reports += 1;
  }

  return {
    hidden,
    groups: [...groups.values()]
      .map((g) => ({ ...g.base, variants: [...g.variants], notes: g.notes, reports: g.reports }))
      .sort((a, b) => b.reports - a.reports || a.firstAt.localeCompare(b.firstAt)),
  };
}

async function loadReviewableCategory(db: AdminClient, adminId: string, categoryId: string) {
  const category = ensureMaybe(
    await db.from("categories").select("id, day").eq("id", categoryId).maybeSingle(),
    "load category",
  );
  if (!category) throw new AppError("not_found", "Kategorija ne postoji.");
  const open = await reviewableDays(db, adminId, [category.day]);
  if (!open.has(category.day)) throw new AppError("locked", "Prvo odigraj taj dan.");
  return category;
}

export type Approval =
  | { readonly mode: "new"; readonly label: string; readonly prior: PriorLevel }
  | { readonly mode: "alias"; readonly answerId: string };

export interface ApprovalResult {
  readonly reports: number;
  readonly rescored: number;
}

export async function approveReports(
  adminId: string,
  categoryId: string,
  normalized: string,
  approval: Approval,
  reviewerNote: string | null,
): Promise<ApprovalResult> {
  const db = supabaseAdmin();
  const category = await loadReviewableCategory(db, adminId, categoryId);

  const candidates = ensure(
    await db.from("category_answers").select("id, label, keys, prior_share").eq("category_id", categoryId),
    "load answers",
  );

  const newKeys = new Set([normalized]);
  if (approval.mode === "new") {
    const labelKey = normalizeAnswer(approval.label);
    if (!labelKey) throw new AppError("invalid", "Naziv odgovora je prazan.");
    newKeys.add(labelKey);
  }
  const targetId = approval.mode === "alias" ? approval.answerId : null;
  if (targetId && !candidates.some((c) => c.id === targetId)) throw new AppError("invalid", "Odgovor ne postoji.");

  const clash = candidates.find((c) => c.id !== targetId && c.keys.some((k) => newKeys.has(k)));
  if (clash) throw new AppError("clash", `Taj oblik već pripada odgovoru „${clash.label}”.`);

  // A bare surname shared with other answers must stay ambiguous: the game asks "Koga misliš?".
  const sharedSurname = candidates.find(
    (c) =>
      c.id !== targetId &&
      c.keys.some((k) => k.includes(" ") && newKeys.has(k.slice(k.lastIndexOf(" ") + 1))),
  );
  if (sharedSurname) {
    throw new AppError(
      "clash",
      `To prezime ima i „${sharedSurname.label}”. Igra u tom slučaju nudi izbor, pa ga ne dodaj kao varijantu.`,
    );
  }

  let answerId: string;
  let priorShare: number;
  if (approval.mode === "new") {
    if (candidates.some((c) => c.label === approval.label.trim())) {
      throw new AppError("clash", "Odgovor s tim nazivom već postoji. Dodaj ga kao varijantu.");
    }
    priorShare = REPORTED_ANSWER_PRIORS[approval.prior];
    const inserted = ensure(
      await db
        .from("category_answers")
        .insert({ category_id: categoryId, label: approval.label.trim(), keys: [...newKeys], prior_share: priorShare })
        .select("id")
        .single(),
      "insert answer",
    );
    answerId = inserted.id;
  } else {
    const target = candidates.find((c) => c.id === approval.answerId);
    if (!target) throw new AppError("invalid", "Odgovor ne postoji.");
    ensureOk(
      await db
        .from("category_answers")
        .update({ keys: [...new Set([...target.keys, ...newKeys])] })
        .eq("id", target.id),
      "extend answer keys",
    );
    answerId = target.id;
    priorShare = target.prior_share ?? 1 / candidates.length;
  }

  const resolved = ensure(
    await db
      .from("answer_reports")
      .update({
        status: "approved",
        answer_id: answerId,
        reviewer_note: reviewerNote,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("category_id", categoryId)
      .eq("normalized", normalized)
      .eq("status", "pending")
      .select("id"),
    "resolve reports",
  );

  const rescored = await rescoreCategory(db, category.day, categoryId, answerId, priorShare);
  return { reports: resolved.length, rescored };
}

export async function rejectReports(
  adminId: string,
  categoryId: string,
  normalized: string,
  reviewerNote: string | null,
): Promise<number> {
  const db = supabaseAdmin();
  await loadReviewableCategory(db, adminId, categoryId);
  const rows = ensure(
    await db
      .from("answer_reports")
      .update({
        status: "rejected",
        reviewer_note: reviewerNote,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("category_id", categoryId)
      .eq("normalized", normalized)
      .eq("status", "pending")
      .select("id"),
    "reject reports",
  );
  return rows.length;
}

/**
 * Re-judges every finished match of the day whose wrong answer in this category now matches the
 * approved answer, and replays it through the engine. In-progress matches are left alone: their
 * state is live and the player is still answering.
 */
async function rescoreCategory(
  db: AdminClient,
  day: string,
  categoryId: string,
  answerId: string,
  priorShare: number,
): Promise<number> {
  const [candidates, wrongMoves, same, total] = await Promise.all([
    db.from("category_answers").select("id, keys").eq("category_id", categoryId),
    db
      .from("moves")
      .select("match_id, slot, raw_answer")
      .eq("category_id", categoryId)
      .is("answer_id", null)
      .not("raw_answer", "is", null),
    db.from("moves").select("id", { count: "exact", head: true }).eq("category_id", categoryId).eq("answer_id", answerId),
    db.from("moves").select("id", { count: "exact", head: true }).eq("category_id", categoryId).not("answer_id", "is", null),
  ]);
  if (same.error || total.error) throw new Error("Failed to count answers for rescore");

  const answerSet = ensure(candidates, "load answers for rescore");
  const hits = ensure(wrongMoves, "load wrong moves").filter(
    (m) => m.raw_answer !== null && matchAnswer(m.raw_answer, answerSet) === answerId,
  );
  if (hits.length === 0) return 0;

  // One share for everyone rescored now: they all answered before the answer existed.
  const share = smoothedShare({ sameCount: same.count ?? 0, totalCount: total.count ?? 0, priorShare });

  const matches = ensure(
    await db
      .from("matches")
      .select("id")
      .eq("day", day)
      .eq("status", "finished")
      .in(
        "id",
        hits.map((h) => h.match_id),
      ),
    "load matches to rescore",
  );

  let rescored = 0;
  for (const { id } of matches) {
    const overrides = new Map<number, Override>(
      hits.filter((h) => h.match_id === id).map((h) => [h.slot, { answerId, share }]),
    );
    const moves = ensure(
      await db
        .from("moves")
        .select("slot, raw_answer, answer_id, share, served_at, answered_at")
        .eq("match_id", id)
        .not("answered_at", "is", null)
        .order("answered_at"),
      "load moves for rescore",
    );
    const result = rescoreMatch(
      moves.map((m) => ({
        slot: m.slot,
        rawAnswer: m.raw_answer,
        answerId: m.answer_id,
        share: m.share,
        responseMs: m.answered_at ? Date.parse(m.answered_at) - Date.parse(m.served_at) : null,
      })),
      overrides,
    );
    ensureOk(
      await db.rpc("apply_rescore", {
        p_match_id: id,
        p_moves: result.moves.map((m) => ({
          slot: m.slot,
          answer_id: m.answerId,
          share: m.share,
          meters: m.meters,
          outcome: m.outcome,
        })),
        p_drop_slots: [...result.dropSlots],
        p_goals_for: result.state.goalsFor,
        p_goals_against: result.state.goalsAgainst,
      }),
      "apply rescore",
    );
    rescored += 1;
  }
  return rescored;
}
