"use client";

import { useState } from "react";
import type { GameView } from "@/lib/game/view";
import { Game, type GameActions } from "../igra/Game";
import { loadDemoAction, startDemoAction, submitDemoAction } from "./actions";

const DEMO_ACTIONS: GameActions = { load: loadDemoAction, submit: submitDemoAction };

/** The intro waits for a click, so the 25-second clock never starts on page load. */
export function DemoClient({ inProgress }: { readonly inProgress: boolean }) {
  const [view, setView] = useState<GameView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const begin = async (fresh: boolean) => {
    setPending(true);
    setError(null);
    try {
      setView(await (fresh ? startDemoAction() : loadDemoAction()));
    } catch {
      setError("Demo se nije učitao. Pokušaj ponovno.");
    } finally {
      setPending(false);
    }
  };

  if (view) return <Game initialView={view} actions={DEMO_ACTIONS} />;

  return (
    <div className="stack-sm">
      <div className="demo-start">
        {inProgress ? (
          <>
            <button type="button" className="button" disabled={pending} onClick={() => void begin(false)}>
              {pending ? "Učitavam…" : "Nastavi demo"}
            </button>
            <button type="button" className="button button--quiet" disabled={pending} onClick={() => void begin(true)}>
              Počni ispočetka
            </button>
          </>
        ) : (
          <button type="button" className="button" disabled={pending} onClick={() => void begin(true)}>
            {pending ? "Učitavam…" : "Počni demo utakmicu"}
          </button>
        )}
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
