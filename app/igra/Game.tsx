"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Pitch } from "@/components/Pitch";
import { Scoreboard } from "@/components/Scoreboard";
import { formatDay } from "@/lib/day";
import { ANSWER_WINDOW_MS, type MatchState, tierForShare } from "@/lib/game/engine";
import { formatScore } from "@/lib/game/result";
import type { GameView, MoveView } from "@/lib/game/view";
import { loadGameAction, submitAnswerAction } from "./actions";

const REVEAL_MS = 1800;

type Stage =
  | { readonly kind: "question" }
  | { readonly kind: "submitting" }
  | { readonly kind: "reveal"; readonly move: MoveView; readonly state: MatchState };

function outcomeTitle(move: MoveView): { readonly text: string; readonly tone: "good" | "bad" } {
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

function moveEmoji(move: MoveView): string {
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

function sharePercent(share: number | null): string | null {
  if (share === null) return null;
  const percent = share * 100;
  return percent < 1 ? "manje od 1 %" : `oko ${Math.round(percent)} %`;
}

function progressLabel(state: MatchState, isStoppage: boolean): string {
  if (isStoppage) return `${state.half}. poluvrijeme, nadoknada`;
  const index = state.slot - (state.half === 1 ? 0 : 4);
  return `${state.half}. poluvrijeme, kategorija ${index} od 4`;
}

export function Game({ initialView }: { readonly initialView: GameView }) {
  const [view, setView] = useState<GameView>(initialView);
  const [stage, setStage] = useState<Stage>({ kind: "question" });
  const [answer, setAnswer] = useState("");
  const [remaining, setRemaining] = useState(ANSWER_WINDOW_MS);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const deadline = useRef<number>(0);
  const submitting = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const current = view.status === "playing" ? view.current : null;

  // Anchor the deadline to the server's remaining time, not to the client clock.
  useEffect(() => {
    if (!current) return;
    deadline.current = Date.now() + current.remainingMs;
    setRemaining(current.remainingMs);
    submitting.current = false;
    inputRef.current?.focus();
  }, [current]);

  const reload = useCallback(async () => {
    try {
      setView(await loadGameAction());
      setAnswer("");
      setStage({ kind: "question" });
      setError(null);
    } catch {
      setError("Veza je pukla. Osvježi stranicu, timer ostaje isti.");
    }
  }, []);

  const submit = useCallback(
    async (value: string) => {
      if (!current || submitting.current) return;
      submitting.current = true;
      setStage({ kind: "submitting" });

      try {
        const result = await submitAnswerAction({ slot: current.slot, answer: value });
        if (!result.move || !result.state) {
          await reload();
          return;
        }
        setStage({ kind: "reveal", move: result.move, state: result.state });
        window.setTimeout(() => void reload(), REVEAL_MS);
      } catch {
        submitting.current = false;
        setStage({ kind: "question" });
        setError("Odgovor nije poslan. Pokušaj ponovno.");
      }
    },
    [current, reload],
  );

  useEffect(() => {
    if (!current || stage.kind !== "question") return;
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline.current - Date.now());
      setRemaining(left);
      if (left === 0) void submit("");
    }, 100);
    return () => window.clearInterval(id);
  }, [current, stage.kind, submit]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (answer.trim()) void submit(answer);
  };

  if (view.status === "no_set") {
    return (
      <div className="panel">
        <h2>Danas nema utakmice</h2>
        <p className="muted" style={{ marginBottom: 0 }}>
          Set kategorija za {formatDay(view.day)} još nije objavljen. Novi set kreće u ponoć.
        </p>
      </div>
    );
  }

  if (view.status === "finished") {
    const { state, benchmark, history } = view;
    const verdict = { W: "Pobijedio si", D: "Remi", L: "Izgubio si" }[benchmark.result];
    const shareText = [
      `Do gola? ${formatDay(view.day)}`,
      `${formatScore(state)} ${history.map(moveEmoji).join("")}`,
      typeof window === "undefined" ? "" : window.location.origin,
    ].join("\n");

    const onShare = async () => {
      try {
        if (navigator.share) await navigator.share({ text: shareText });
        else {
          await navigator.clipboard.writeText(shareText);
          setCopied(true);
        }
      } catch {
        // User cancelled the share sheet.
      }
    };

    return (
      <div className="stack">
        <Scoreboard goalsFor={state.goalsFor} goalsAgainst={state.goalsAgainst} meta="Kraj utakmice" />
        <div className="panel">
          <h2>
            {verdict} protiv prosječnog igrača dana ({formatScore(benchmark)})
          </h2>
          <p className="muted small" style={{ marginBottom: 0 }}>
            {benchmark.provisional
              ? `Privremeno, prema ${benchmark.sample} odigranih utakmica. Konačni rezultat stiže u ponoć.`
              : `Prema ${benchmark.sample} odigranih utakmica.`}
          </p>
        </div>
        <button type="button" className="button" onClick={() => void onShare()}>
          {copied ? "Kopirano" : "Podijeli rezultat"}
        </button>
        <ul className="history">
          {history.map((move) => (
            <li key={move.slot}>
              <span>
                <span className="history__prompt">{move.prompt}</span>
                <br />
                {move.answer ?? "Bez odgovora"}
                {move.matchedLabel && move.matchedLabel !== move.answer ? ` (${move.matchedLabel})` : ""}
              </span>
              <span className="history__result">
                {moveEmoji(move)} {outcomeTitle(move).text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const shown = stage.kind === "reveal" ? stage.state : view.state;
  const seconds = Math.ceil(remaining / 1000);
  const fraction = remaining / ANSWER_WINDOW_MS;

  return (
    <div className="stack">
      <Scoreboard
        goalsFor={shown.goalsFor}
        goalsAgainst={shown.goalsAgainst}
        meta={progressLabel(view.state, view.current.isStoppage)}
      />
      <Pitch ball={shown.ball} phase={shown.phase} />

      {stage.kind === "reveal" ? (
        <div className="panel reveal" aria-live="polite">
          <div className={`reveal__title reveal__title--${outcomeTitle(stage.move).tone}`}>
            {outcomeTitle(stage.move).text}
          </div>
          {stage.move.matchedLabel ? (
            <p style={{ marginBottom: 0 }}>
              {stage.move.matchedLabel}: isto je odgovorilo {sharePercent(stage.move.share)} igrača.
            </p>
          ) : stage.move.answer ? (
            <p style={{ marginBottom: 0 }}>„{stage.move.answer}“ nije točan odgovor.</p>
          ) : null}
        </div>
      ) : (
        <div className="panel stack">
          <p className="prompt">{view.current.prompt}</p>
          <div className="timer" role="timer" aria-label={`Preostalo ${seconds} sekundi`}>
            <div
              className={`timer__fill${seconds <= 5 ? " timer__fill--low" : ""}`}
              style={{ transform: `scaleX(${fraction})` }}
            />
          </div>
          <form className="answer-row" onSubmit={onSubmit}>
            <label htmlFor="answer" className="sr-only">
              Tvoj odgovor
            </label>
            <input
              ref={inputRef}
              id="answer"
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              maxLength={80}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="words"
              spellCheck={false}
              enterKeyHint="send"
              disabled={stage.kind === "submitting"}
            />
            <button type="submit" className="button" disabled={stage.kind === "submitting" || !answer.trim()}>
              {seconds} s
            </button>
          </form>
        </div>
      )}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
