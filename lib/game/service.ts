import "server-only";
import { loadDayLeaderboard } from "../leaderboard-service";
import { gameDay } from "../day";
import { ensure, ensureMaybe, ensureOk } from "../errors";
import type { AdminClient } from "../supabase/admin";
import { supabaseAdmin } from "../supabase/admin";
import type { CategoryRow, MatchRow, MoveRow } from "../supabase/database.types";
import {
  ANSWER_WINDOW_MS,
  applyAnswer,
  type AnswerVerdict,
  type Half,
  isStoppageSlot,
  type MatchState,
  type MoveOutcome,
  NETWORK_GRACE_MS,
  TOTAL_SLOTS,
} from "./engine";
import { loadDayInsights, loadPlayerGlance } from "./insights-service";
import { resolveAnswer } from "./matching";
import { loadReportStates } from "../reports/service";
import { smoothedShare } from "./rarity";
import { compareScores } from "./result";
import type { BenchmarkView, GameView, MoveView, SubmitResult } from "./view";

export type CategoryMap = ReadonlyMap<number, CategoryRow>;

function toState(row: MatchRow): MatchState {
  return {
    half: (row.half === 2 ? 2 : 1) as Half,
    slot: row.slot,
    ball: row.ball,
    phase: row.phase,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    finished: row.status === "finished",
  };
}

export async function loadCategories(db: AdminClient, day: string): Promise<CategoryMap> {
  const rows = ensure(
    await db.from("categories").select("*").eq("day", day),
    "load categories",
  );
  return new Map(rows.map((row) => [row.slot, row]));
}

async function getMatch(db: AdminClient, userId: string, day: string): Promise<MatchRow | null> {
  return ensureMaybe(
    await db.from("matches").select("*").eq("user_id", userId).eq("day", day).maybeSingle(),
    "load match",
  );
}

async function getOrCreateMatch(db: AdminClient, userId: string, day: string): Promise<MatchRow> {
  const existing = await getMatch(db, userId, day);
  if (existing) return existing;

  ensureOk(
    await db.from("matches").upsert({ user_id: userId, day }, { onConflict: "user_id,day", ignoreDuplicates: true }),
    "create match",
  );
  const created = await getMatch(db, userId, day);
  if (!created) throw new Error("Match was not created");
  return created;
}

async function reloadMatch(db: AdminClient, matchId: string): Promise<MatchRow> {
  return ensure(await db.from("matches").select("*").eq("id", matchId).single(), "reload match");
}

async function getMove(db: AdminClient, matchId: string, slot: number): Promise<MoveRow | null> {
  return ensureMaybe(
    await db.from("moves").select("*").eq("match_id", matchId).eq("slot", slot).maybeSingle(),
    "load move",
  );
}

/** The timer starts the first time a category is served and never resets, so reloading can't buy time. */
async function ensureServedMove(db: AdminClient, matchId: string, category: CategoryRow): Promise<MoveRow> {
  const existing = await getMove(db, matchId, category.slot);
  if (existing) return existing;

  ensureOk(
    await db
      .from("moves")
      .upsert(
        { match_id: matchId, category_id: category.id, slot: category.slot },
        { onConflict: "match_id,slot", ignoreDuplicates: true },
      ),
    "serve move",
  );
  const served = await getMove(db, matchId, category.slot);
  if (!served) throw new Error("Move was not created");
  return served;
}

function isExpired(move: MoveRow, now: number): boolean {
  return now - Date.parse(move.served_at) > ANSWER_WINDOW_MS + NETWORK_GRACE_MS;
}

export interface Commit {
  readonly verdict: AnswerVerdict;
  readonly rawAnswer: string | null;
  readonly answerId: string | null;
  readonly share: number | null;
}

interface Committed {
  readonly match: MatchRow;
  readonly outcome: MoveOutcome;
  readonly meters: number;
}

async function commitMove(db: AdminClient, match: MatchRow, commit: Commit): Promise<Committed> {
  const { outcome, meters, next } = applyAnswer(toState(match), commit.verdict);

  const { error } = await db.rpc("record_move", {
    p_match_id: match.id,
    p_slot: match.slot,
    p_raw_answer: commit.rawAnswer,
    p_answer_id: commit.answerId,
    p_share: commit.share,
    p_meters: meters,
    p_outcome: outcome,
    p_half: next.half,
    p_next_slot: next.slot,
    p_ball: next.ball,
    p_phase: next.phase,
    p_goals_for: next.goalsFor,
    p_goals_against: next.goalsAgainst,
    p_finished: next.finished,
  });
  // A concurrent submit for the same slot loses the race silently (record_move returns false);
  // a real conflict raises and is surfaced.
  if (error) throw new Error(`record_move: ${error.message}`);

  return { match: await reloadMatch(db, match.id), outcome, meters };
}

export interface Judged extends Omit<Commit, "rawAnswer"> {
  readonly label: string | null;
}

export interface Ambiguous {
  readonly ambiguous: true;
}

export interface NeedsConfirm {
  readonly confirm: string;
}

/** Matches a typed answer against the category and prices it from every player's moves. Read-only. */
export async function judgeAnswer(
  db: AdminClient,
  categoryId: string,
  rawAnswer: string,
  responseMs: number,
): Promise<Judged | Ambiguous | NeedsConfirm> {
  const candidates = ensure(
    await db.from("category_answers").select("id, label, keys, prior_share").eq("category_id", categoryId),
    "load answers",
  );
  const resolution = resolveAnswer(rawAnswer, candidates);
  if (resolution.kind === "ambiguous") return { ambiguous: true };
  if (resolution.kind === "none") return { verdict: { kind: "wrong" }, answerId: null, share: null, label: null };
  const answerId = resolution.id;
  if (resolution.partial) {
    const label = candidates.find((c) => c.id === answerId)?.label;
    if (label) return { confirm: label };
  }

  const [same, total] = await Promise.all([
    db.from("moves").select("id", { count: "exact", head: true }).eq("category_id", categoryId).eq("answer_id", answerId),
    db.from("moves").select("id", { count: "exact", head: true }).eq("category_id", categoryId).not("answer_id", "is", null),
  ]);
  if (same.error || total.error) throw new Error("Failed to count answers");

  const candidate = candidates.find((c) => c.id === answerId);
  const priorShare = candidate?.prior_share ?? 1 / candidates.length;
  const share = smoothedShare({ sameCount: same.count ?? 0, totalCount: total.count ?? 0, priorShare });

  return { verdict: { kind: "correct", share, responseMs }, answerId, share, label: candidate?.label ?? null };
}

/** Resolves expired moves as timeouts until a live category (or the final whistle) is reached. */
async function advanceToLiveMove(
  db: AdminClient,
  match: MatchRow,
  categories: CategoryMap,
): Promise<{ match: MatchRow; move: MoveRow | null }> {
  let current = match;
  for (let guard = 0; guard <= TOTAL_SLOTS; guard += 1) {
    if (current.status === "finished") return { match: current, move: null };

    const category = categories.get(current.slot);
    if (!category) throw new Error(`Category for slot ${current.slot} is missing`);

    const move = await ensureServedMove(db, current.id, category);
    if (move.answered_at === null && !isExpired(move, Date.now())) return { match: current, move };

    if (move.answered_at !== null) {
      // The move is recorded but the match row didn't advance; record_move makes this impossible.
      throw new Error(`Inconsistent state for match ${current.id} slot ${current.slot}`);
    }

    const committed = await commitMove(db, current, {
      verdict: { kind: "timeout" },
      rawAnswer: null,
      answerId: null,
      share: null,
    });
    current = committed.match;
  }
  throw new Error("Too many expired moves");
}

async function loadHistory(db: AdminClient, matchId: string, categories: CategoryMap): Promise<MoveView[]> {
  const moves = ensure(
    await db.from("moves").select("*").eq("match_id", matchId).not("answered_at", "is", null).order("answered_at"),
    "load history",
  );

  const answerIds = moves.map((m) => m.answer_id).filter((id): id is string => id !== null);
  const labels = new Map<string, string>();
  if (answerIds.length > 0) {
    const rows = ensure(
      await db.from("category_answers").select("id, label").in("id", answerIds),
      "load answer labels",
    );
    for (const row of rows) labels.set(row.id, row.label);
  }

  return moves.flatMap((move) => {
    if (!move.outcome) return [];
    return [
      {
        slot: move.slot,
        prompt: categories.get(move.slot)?.prompt ?? "",
        answer: move.raw_answer,
        matchedLabel: move.answer_id ? (labels.get(move.answer_id) ?? null) : null,
        outcome: move.outcome,
        meters: move.meters,
        share: move.share,
      },
    ];
  });
}

export async function loadBenchmark(db: AdminClient, day: string, state: MatchState): Promise<BenchmarkView> {
  const rows = ensure(await db.rpc("day_benchmarks", { p_from: day, p_to: day }), "load benchmark");
  const bench = rows[0] ?? { goals_for: 0, goals_against: 0, sample: 0 };
  const benchScore = { goalsFor: bench.goals_for, goalsAgainst: bench.goals_against };
  return {
    ...benchScore,
    sample: bench.sample,
    result: compareScores(state, benchScore),
    provisional: day === gameDay(),
  };
}

async function buildView(db: AdminClient, userId: string, match: MatchRow, categories: CategoryMap): Promise<GameView> {
  const { match: live, move } = await advanceToLiveMove(db, match, categories);
  const state = toState(live);
  const history = await loadHistory(db, live.id, categories);

  if (!move) {
    // Only reachable with the viewer's own match finished: insights reveal the day's answers.
    const [benchmark, insights, glance, reports, leaderboard] = await Promise.all([
      loadBenchmark(db, live.day, state),
      loadDayInsights(db, live.day, state, history, categories),
      loadPlayerGlance(userId),
      loadReportStates(db, live.id),
      loadDayLeaderboard(live.day, userId),
    ]);
    return { status: "finished", day: live.day, state, history, benchmark, insights, glance, reports, leaderboard };
  }

  const category = categories.get(move.slot);
  const elapsed = Date.now() - Date.parse(move.served_at);
  return {
    status: "playing",
    day: live.day,
    state,
    history,
    current: {
      slot: move.slot,
      prompt: category?.prompt ?? "",
      remainingMs: Math.max(0, ANSWER_WINDOW_MS - elapsed),
      isStoppage: isStoppageSlot(move.slot),
    },
  };
}

export function isSetComplete(categories: CategoryMap): boolean {
  for (let slot = 1; slot <= TOTAL_SLOTS; slot += 1) if (!categories.has(slot)) return false;
  return true;
}

/**
 * Today's set. If nobody imported one, the oldest reserve set is moved onto today (once, atomically)
 * so the game never goes dark. Only ever called for today: future days must stay empty until imported.
 */
async function todaysCategories(db: AdminClient, day: string): Promise<CategoryMap> {
  const categories = await loadCategories(db, day);
  if (isSetComplete(categories) || categories.size > 0) return categories;
  const { data: promoted, error } = await db.rpc("promote_reserve_set", { p_day: day });
  if (error) {
    // Before migration 0008 the function doesn't exist; behave as "no set" rather than crash.
    console.error("promote_reserve_set failed", error);
    return categories;
  }
  if (promoted) console.warn(`No set for ${day}: promoted a reserve set.`);
  return promoted ? loadCategories(db, day) : categories;
}

export type TodayStatus = "no_set" | "not_started" | "in_progress" | "finished";

/**
 * Read-only check of today's match. Unlike loadGame it never creates a match or serves a
 * category, so it can't start the timer just because someone opened the home page.
 */
export async function peekToday(userId: string): Promise<TodayStatus> {
  const db = supabaseAdmin();
  const day = gameDay();
  const [categories, match] = await Promise.all([todaysCategories(db, day), getMatch(db, userId, day)]);
  if (!isSetComplete(categories)) return "no_set";
  if (!match) return "not_started";
  return match.status === "finished" ? "finished" : "in_progress";
}

export async function loadGame(userId: string): Promise<GameView> {
  const db = supabaseAdmin();
  const day = gameDay();
  const categories = await todaysCategories(db, day);
  if (!isSetComplete(categories)) return { status: "no_set", day };

  const match = await getOrCreateMatch(db, userId, day);
  return buildView(db, userId, match, categories);
}

/**
 * Records the answer but does not serve the next category: the client shows the outcome first
 * and then calls loadGame, so the answer window starts only when the prompt is on screen.
 */
export async function submitAnswer(userId: string, slot: number, rawAnswer: string): Promise<SubmitResult> {
  const db = supabaseAdmin();
  const day = gameDay();

  const match = await getMatch(db, userId, day);
  // Stale client (double tap, second tab, day rolled over): the client resyncs via loadGame.
  if (!match || match.status !== "in_progress" || match.slot !== slot) return { move: null, state: null };

  const move = await getMove(db, match.id, slot);
  if (!move || move.answered_at !== null) return { move: null, state: toState(match) };

  const category = ensure(
    await db.from("categories").select("prompt").eq("id", move.category_id).single(),
    "load category",
  );

  const trimmed = rawAnswer.trim();
  const now = Date.now();
  // Measured on the server from when the category was served, like the deadline itself.
  const responseMs = now - Date.parse(move.served_at);
  const judgement: Judged | Ambiguous | NeedsConfirm =
    isExpired(move, now) || trimmed.length === 0
      ? { verdict: { kind: "timeout" }, answerId: null, share: null, label: null }
      : await judgeAnswer(db, move.category_id, trimmed, responseMs);

  // Nothing is recorded: the move stays open and the server clock keeps the deadline honest.
  if ("ambiguous" in judgement) return { move: null, state: toState(match), ambiguous: true };
  if ("confirm" in judgement) return { move: null, state: toState(match), confirm: judgement.confirm };
  const judged = judgement;

  const rawToStore = trimmed.length > 0 ? trimmed : null;
  const committed = await commitMove(db, match, { ...judged, rawAnswer: rawToStore });

  return {
    move: {
      slot,
      prompt: category.prompt,
      answer: rawToStore,
      matchedLabel: judged.label,
      outcome: committed.outcome,
      meters: committed.meters,
      share: judged.share,
    },
    state: toState(committed.match),
  };
}
