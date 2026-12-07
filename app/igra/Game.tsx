"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Pitch } from "@/components/Pitch";
import { Scoreboard } from "@/components/Scoreboard";
import { formatDay } from "@/lib/day";
import { ANSWER_WINDOW_MS, type MatchState } from "@/lib/game/engine";
import { isSoundEnabled, playSound, setSoundEnabled, unlockSound } from "@/lib/sound";
import type { GameView, MoveView, SubmitResult } from "@/lib/game/view";
import { loadGameAction, submitAnswerAction } from "./actions";
import { Finished } from "./Finished";
import { outcomeTitle, sharePercent } from "./format";

const REVEAL_MS = 1800;

type Stage =
  | { readonly kind: "question" }
  | { readonly kind: "submitting" }
  | { readonly kind: "reveal"; readonly move: MoveView; readonly state: MatchState };

function progressLabel(state: MatchState, isStoppage: boolean): string {
  if (isStoppage) return `${state.half}. poluvrijeme, nadoknada`;
  const index = state.slot - (state.half === 1 ? 0 : 4);
  return `${state.half}. poluvrijeme, kategorija ${index} od 4`;
}

export interface GameActions {
  readonly load: () => Promise<GameView>;
  readonly submit: (input: { slot: number; answer: string }) => Promise<SubmitResult>;
}

const DAILY: GameActions = { load: loadGameAction, submit: submitAnswerAction };

export function Game({
  initialView,
  actions = DAILY,
}: {
  readonly initialView: GameView;
  /** The demo plugs in its own cookie-backed actions; everything else is the daily match. */
  readonly actions?: GameActions;
}) {
  const [view, setView] = useState<GameView>(initialView);
  const [stage, setStage] = useState<Stage>({ kind: "question" });
  const [answer, setAnswer] = useState("");
  const [remaining, setRemaining] = useState(ANSWER_WINDOW_MS);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(true);
  /** The last answer fit several valid answers; the player should type the full name. */
  const [ambiguous, setAmbiguous] = useState(false);
  /** Only the surname matched: "Misliš <full name>?" waits for the player's yes or no. */
  const [confirm, setConfirm] = useState<string | null>(null);
  const router = useRouter();

  // localStorage is client-only; read it after mount to keep the first render hydration-safe.
  useEffect(() => setSound(isSoundEnabled()), []);

  const toggleSound = () => {
    const next = !sound;
    setSoundEnabled(next);
    setSound(next);
    if (next) unlockSound();
  };

  const deadline = useRef<number>(0);
  const submitting = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const current = view.status === "playing" ? view.current : null;

  // Anchor the deadline to the server's remaining time, not to the client clock.
  useEffect(() => {
    if (!current) return;
    deadline.current = Date.now() + current.remainingMs;
    setRemaining(current.remainingMs);
    setAmbiguous(false);
    setConfirm(null);
    submitting.current = false;
    inputRef.current?.focus();
  }, [current]);

  const reload = useCallback(async () => {
    try {
      const next = await actions.load();
      setView(next);
      // The final whistle changes server-rendered bits too (streak in the header).
      if (next.status === "finished") router.refresh();
      setAnswer("");
      setStage({ kind: "question" });
      setError(null);
    } catch {
      setError("Veza je pukla. Osvježi stranicu, timer ostaje isti.");
    }
  }, [router, actions]);

  const submit = useCallback(
    async (value: string) => {
      if (!current || submitting.current) return;
      submitting.current = true;
      setStage({ kind: "submitting" });

      try {
        const result = await actions.submit({ slot: current.slot, answer: value });
        if (result.ambiguous || result.confirm) {
          setAmbiguous(result.ambiguous === true);
          setConfirm(result.confirm ?? null);
          submitting.current = false;
          setStage({ kind: "question" });
          inputRef.current?.focus();
          return;
        }
        setAmbiguous(false);
        setConfirm(null);
        if (!result.move || !result.state) {
          await reload();
          return;
        }
        setStage({ kind: "reveal", move: result.move, state: result.state });
        if (result.move.outcome === "goal") playSound("goal");
        else if (result.move.outcome === "conceded") playSound("conceded");
        window.setTimeout(() => void reload(), REVEAL_MS);
      } catch {
        submitting.current = false;
        setStage({ kind: "question" });
        setError("Odgovor nije poslan. Pokušaj ponovno.");
      }
    },
    [current, reload, actions],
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
    // Submitting is a user gesture: the only safe moment to let the browser start audio.
    unlockSound();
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

  if (view.status === "finished") return <Finished view={view} />;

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
      <button
        type="button"
        className="sound-toggle"
        onClick={toggleSound}
        aria-pressed={sound}
        aria-label={sound ? "Isključi zvuk" : "Uključi zvuk"}
      >
        {sound ? "🔊 Zvuk" : "🔇 Bez zvuka"}
      </button>
      <Pitch ball={shown.ball} phase={shown.phase} />

      {stage.kind === "reveal" ? (
        <div className="panel reveal" aria-live="polite">
          <div className={`reveal__title reveal__title--${outcomeTitle(stage.move).tone}`}>
            {outcomeTitle(stage.move).text}
          </div>
          {stage.move.matchedLabel ? (
            <p style={{ marginBottom: 0 }}>
              {stage.move.answer && stage.move.answer.trim().toLowerCase() !== stage.move.matchedLabel.toLowerCase() ? (
                <>
                  „{stage.move.answer}” priznato kao <strong>{stage.move.matchedLabel}</strong>.{" "}
                </>
              ) : (
                <>{stage.move.matchedLabel}: </>
              )}
              isto je odgovorilo {sharePercent(stage.move.share)} igrača.
            </p>
          ) : stage.move.answer ? (
            <p style={{ marginBottom: 0 }}>„{stage.move.answer}“ nije točan odgovor.</p>
          ) : null}
        </div>
      ) : (
        <div className="panel stack">
          <p className="prompt">{view.current.prompt}</p>
          <div className="timer-row">
            <div className="timer" aria-hidden="true">
              <div
                className={`timer__fill${seconds <= 5 ? " timer__fill--low" : ""}`}
                style={{ transform: `scaleX(${fraction})` }}
              />
            </div>
            <span
              className={`timer__count${seconds <= 5 ? " timer__count--low" : ""}`}
              role="timer"
              aria-label={`Preostalo ${seconds} sekundi`}
            >
              {seconds}
            </span>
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
              onKeyDown={unlockSound}
              maxLength={80}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="words"
              spellCheck={false}
              enterKeyHint="send"
              disabled={stage.kind === "submitting"}
            />
            <button type="submit" className="button" disabled={stage.kind === "submitting" || !answer.trim()}>
              Pucaj
            </button>
          </form>
          {confirm ? (
            <div className="clarify" role="status" aria-live="polite">
              <span>Misliš {confirm}?</span>
              <span className="clarify__actions">
                <button
                  type="button"
                  className="button button--small"
                  disabled={stage.kind === "submitting"}
                  onClick={() => {
                    unlockSound();
                    setAnswer(confirm);
                    void submit(confirm);
                  }}
                >
                  Da
                </button>
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={() => {
                    setConfirm(null);
                    inputRef.current?.focus();
                  }}
                >
                  Ne
                </button>
              </span>
            </div>
          ) : null}
          {ambiguous ? (
            <p className="clarify" role="status" aria-live="polite">
              Više odgovora odgovara tom upisu. Napiši puno ime i prezime.
            </p>
          ) : null}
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
