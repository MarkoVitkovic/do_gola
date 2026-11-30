import { tierForShare } from "@/lib/game/engine";
import type { Result } from "@/lib/game/result";
import type { MoveView } from "@/lib/game/view";

export type Tone = "good" | "bad";

export function outcomeTitle(move: MoveView): { readonly text: string; readonly tone: Tone } {
  switch (move.outcome) {
    case "goal":
      return { text: "Gol!", tone: "good" };
    case "gain":
      return { text: `${tierForShare(move.share ?? 1).label}, +${move.meters} m`, tone: "good" };
    case "counter_stopped":
      return { text: "Kontra zaustavljena", tone: "good" };
    case "miss":
      return { text: move.answer ? "Promašaj" : "Isteklo vrijeme", tone: "bad" };
    case "conceded":
      return { text: "Primljen gol", tone: "bad" };
  }
}

/** Short form for the result list, where the category already gives context. */
export function outcomeShort(move: MoveView): string {
  switch (move.outcome) {
    case "goal":
      return `+${move.meters} m, gol`;
    case "gain":
      return `+${move.meters} m`;
    case "counter_stopped":
      return "Obrana";
    case "miss":
      return move.answer ? "Promašaj" : "Isteklo";
    case "conceded":
      return "Primljen gol";
  }
}

export function moveEmoji(move: MoveView): string {
  switch (move.outcome) {
    case "goal":
      return "⚽";
    case "gain":
      return move.meters >= 28 ? "🟩" : move.meters >= 18 ? "🟨" : "⬜";
    case "counter_stopped":
      return "🧤";
    case "miss":
      return "🟥";
    case "conceded":
      return "🥅";
  }
}

export function sharePercent(share: number | null): string | null {
  if (share === null) return null;
  const percent = share * 100;
  return percent < 1 ? "manje od 1 %" : `oko ${Math.round(percent)} %`;
}

export function formatPercent(percent: number): string {
  if (percent > 0 && percent < 1) return "<1 %";
  return `${Math.round(percent)} %`;
}

export function formatGoalDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  if (diff < 0) return `−${Math.abs(diff)}`;
  return "0";
}

export const RESULT_WORD: Readonly<Record<Result, string>> = { W: "Pobjeda", D: "Remi", L: "Poraz" };

/** Croatian plural for "igrač": 1 igrač, 2–4 igrača, 5+ igrača (and 11–14 igrača). */
export function players(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "igrač" : "igrača";
  return `${count} ${word}`;
}

export function isFirstHalf(slot: number): boolean {
  return slot <= 4 || slot === 9;
}
