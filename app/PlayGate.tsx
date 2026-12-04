"use client";

import { type ReactNode, useState } from "react";
import { Pitch } from "@/components/Pitch";
import type { GameView } from "@/lib/game/view";
import { unlockSound } from "@/lib/sound";
import { loadGameAction } from "./igra/actions";
import { Game } from "./igra/Game";

interface Props {
  readonly inProgress: boolean;
  readonly overline: string;
  /** Rendered below the start button until the game begins (month summary, leagues). */
  readonly children: ReactNode;
}

/**
 * The home page before today's match is finished. The game (and its timer) is only loaded
 * on click, so merely opening the page never serves a category.
 */
export function PlayGate({ inProgress, overline, children }: Props) {
  const [view, setView] = useState<GameView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (view) return <Game key={view.day} initialView={view} />;

  const start = async () => {
    setLoading(true);
    setError(null);
    try {
      setView(await loadGameAction());
    } catch {
      setError("Igru trenutno nije moguće učitati. Pokušaj ponovno.");
      setLoading(false);
    }
  };

  return (
    <div className="stack">
      <div>
        <p className="section-title">{overline}</p>
        <h1 style={{ marginTop: "0.25rem" }}>{inProgress ? "Utakmica je u tijeku" : "Današnja utakmica čeka"}</h1>
      </div>
      <Pitch ball={inProgress ? 25 : 0} phase="attack" />
      <button type="button" className="button" onClick={() => {
          // The kick-off click unlocks audio, so even a timed-out first answer can play a sound.
          unlockSound();
          void start();
        }} disabled={loading}>
        {loading ? "Izlazak na teren…" : inProgress ? "Nastavi utakmicu" : "Igraj"}
      </button>
      <p className="muted small" style={{ margin: 0 }}>
        {inProgress
          ? "Timer trenutne kategorije teče i kad nisi na stranici."
          : "8 kategorija, 25 sekundi za svaku. Timer kreće tek kad klikneš Igraj."}
      </p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </div>
  );
}
