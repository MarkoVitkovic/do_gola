import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { gameDay, isIsoDay } from "../day";
import { ensure } from "../errors";
import { RESERVE_LAST_DAY } from "../reserve";
import { type AdminClient, supabaseAdmin } from "../supabase/admin";
import {
  ANSWER_WINDOW_MS,
  applyAnswer,
  type AnswerVerdict,
  initialState,
  isStoppageSlot,
  NETWORK_GRACE_MS,
  TOTAL_SLOTS,
} from "./engine";
import { loadDayInsights } from "./insights-service";
import { type CategoryMap, isSetComplete, judgeAnswer, loadBenchmark, loadCategories } from "./service";
import type { GameView, MoveView, PlayerGlance, SubmitResult } from "./view";

/**
 * Demo match: a replayable practice run on one fixed past day. Nothing touches the database;
 * the match lives in an HMAC-signed cookie, so it never counts towards points, streaks, leagues
 * or answer statistics. Rarity and the average player come from that day's real matches.
 * Pick the day with DEMO_DAY (YYYY-MM-DD); without it the earliest complete set is used.
 */

export const DEMO_COOKIE = "dg_demo";
export const DEMO_COOKIE_MAX_AGE = 60 * 60 * 24;

const moveSchema = z.object({
  slot: z.number().int().min(1).max(TOTAL_SLOTS),
  raw: z.string().max(80).nullable(),
  aid: z.string().nullable(),
  o: z.enum(["gain", "goal", "miss", "counter_stopped", "conceded"]),
  m: z.number().int(),
  sh: z.number().nullable(),
});

const stateSchema = z.object({
  v: z.literal(1),
  day: z.string(),
  s: z.object({
    half: z.union([z.literal(1), z.literal(2)]),
    slot: z.number().int(),
    ball: z.number(),
    phase: z.enum(["attack", "defend"]),
    goalsFor: z.number().int(),
    goalsAgainst: z.number().int(),
    finished: z.boolean(),
  }),
  /** When the current category was served (ms epoch); null until it is shown. */
  at: z.number().nullable(),
  h: z.array(moveSchema).max(TOTAL_SLOTS),
});

export type DemoState = z.infer<typeof stateSchema>;
type DemoMove = z.infer<typeof moveSchema>;

const EMPTY_GLANCE: PlayerGlance = {
  streak: 0,
  month: { played: 0, won: 0, drawn: 0, lost: 0, points: 0 },
  leagues: [],
};

// --- cookie signing -------------------------------------------------------------------------

function signingKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Nedostaje SUPABASE_SECRET_KEY.");
  return createHmac("sha256", secret).update("do-gola demo cookie v1").digest();
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function encodeDemo(state: DemoState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Null for a missing, tampered or outdated cookie. */
export function decodeDemo(value: string | undefined): DemoState | null {
  if (!value) return null;
  const [payload, mac] = value.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = stateSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// --- the demo day ---------------------------------------------------------------------------

/** The fixed demo day: never today or later, so it can't reveal a live set. */
export async function resolveDemoDay(db: AdminClient = supabaseAdmin()): Promise<string | null> {
  const today = gameDay();
  const configured = process.env.DEMO_DAY;
  if (configured && isIsoDay(configured) && configured > RESERVE_LAST_DAY && configured < today) {
    if (isSetComplete(await loadCategories(db, configured))) return configured;
  }
  const first = ensure(
    await db.from("categories").select("day").eq("slot", TOTAL_SLOTS).gt("day", RESERVE_LAST_DAY).lt("day", today).order("day").limit(1),
    "find demo day",
  )[0];
  if (!first) return null;
  return isSetComplete(await loadCategories(db, first.day)) ? first.day : null;
}

export function freshDemo(day: string): DemoState {
  return { v: 1, day, s: initialState(), at: null, h: [] };
}

// --- playing --------------------------------------------------------------------------------

function play(
  demo: DemoState,
  verdict: AnswerVerdict,
  raw: string | null,
  answerId: string | null,
  share: number | null,
): { demo: DemoState; move: DemoMove } {
  const { outcome, meters, next } = applyAnswer(demo.s, verdict);
  const move: DemoMove = { slot: demo.s.slot, raw, aid: answerId, o: outcome, m: meters, sh: share };
  return { demo: { ...demo, s: next, at: null, h: [...demo.h, move] }, move };
}

const isExpired = (servedAt: number, now: number): boolean => now - servedAt > ANSWER_WINDOW_MS + NETWORK_GRACE_MS;

/** Times out expired categories and serves the next one, like advanceToLiveMove does for real matches. */
function advance(demo: DemoState): DemoState {
  let current = demo;
  for (let guard = 0; guard <= TOTAL_SLOTS && !current.s.finished; guard += 1) {
    const now = Date.now();
    if (current.at === null) return { ...current, at: now };
    if (!isExpired(current.at, now)) return current;
    current = play(current, { kind: "timeout" }, null, null, null).demo;
  }
  return current;
}

async function labelsFor(db: AdminClient, moves: readonly DemoMove[]): Promise<Map<string, string>> {
  const ids = moves.map((m) => m.aid).filter((id): id is string => id !== null);
  if (ids.length === 0) return new Map();
  const rows = ensure(await db.from("category_answers").select("id, label").in("id", ids), "load answer labels");
  return new Map(rows.map((r) => [r.id, r.label]));
}

function toMoveView(move: DemoMove, categories: CategoryMap, labels: ReadonlyMap<string, string>): MoveView {
  return {
    slot: move.slot,
    prompt: categories.get(move.slot)?.prompt ?? "",
    answer: move.raw,
    matchedLabel: move.aid ? (labels.get(move.aid) ?? null) : null,
    outcome: move.o,
    meters: move.m,
    share: move.sh,
  };
}

/** Advances the demo and builds what the Game component renders; the caller stores the new state. */
export async function demoView(input: DemoState): Promise<{ demo: DemoState; view: GameView }> {
  const db = supabaseAdmin();
  const categories = await loadCategories(db, input.day);
  if (!isSetComplete(categories) || input.day >= gameDay()) {
    return { demo: input, view: { status: "no_set", day: input.day } };
  }

  const demo = advance(input);
  const labels = await labelsFor(db, demo.h);
  const history = demo.h.map((m) => toMoveView(m, categories, labels));

  if (demo.s.finished) {
    const [benchmark, insights] = await Promise.all([
      loadBenchmark(db, demo.day, demo.s),
      loadDayInsights(db, demo.day, demo.s, history, categories),
    ]);
    return {
      demo,
      view: {
        status: "finished",
        day: demo.day,
        state: demo.s,
        history,
        benchmark,
        insights,
        glance: EMPTY_GLANCE,
        reports: {},
        demo: true,
      },
    };
  }

  const servedAt = demo.at ?? Date.now();
  return {
    demo,
    view: {
      status: "playing",
      day: demo.day,
      state: demo.s,
      history,
      current: {
        slot: demo.s.slot,
        prompt: categories.get(demo.s.slot)?.prompt ?? "",
        remainingMs: Math.max(0, ANSWER_WINDOW_MS - (Date.now() - servedAt)),
        isStoppage: isStoppageSlot(demo.s.slot),
      },
    },
  };
}

export async function submitDemo(
  demo: DemoState,
  slot: number,
  rawAnswer: string,
): Promise<{ demo: DemoState; result: SubmitResult }> {
  if (demo.s.finished || demo.s.slot !== slot || demo.at === null) {
    return { demo, result: { move: null, state: null } };
  }
  const db = supabaseAdmin();
  const categories = await loadCategories(db, demo.day);
  const category = categories.get(slot);
  if (!category) return { demo, result: { move: null, state: null } };

  const trimmed = rawAnswer.trim();
  const now = Date.now();
  const responseMs = now - demo.at;
  const judgement =
    isExpired(demo.at, now) || trimmed.length === 0
      ? { verdict: { kind: "timeout" } as const, answerId: null, share: null, label: null }
      : await judgeAnswer(db, category.id, trimmed, responseMs);

  if ("ambiguous" in judgement) return { demo, result: { move: null, state: demo.s, ambiguous: true } };
  if ("confirm" in judgement) return { demo, result: { move: null, state: demo.s, confirm: judgement.confirm } };

  const raw = trimmed.length > 0 ? trimmed : null;
  const played = play(demo, judgement.verdict, raw, judgement.answerId, judgement.share);
  return {
    demo: played.demo,
    result: {
      move: { ...toMoveView(played.move, categories, new Map()), matchedLabel: judgement.label },
      state: played.demo.s,
    },
  };
}
