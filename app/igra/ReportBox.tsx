"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import type { ReportState } from "@/lib/game/view";
import { reportAnswerAction } from "./actions";

const NOTE_MAX = 300;

const STATUS_TEXT: Record<Exclude<ReportState, "none">, string> = {
  pending: "Prijavljeno. Čeka pregled.",
  approved: "Prijava prihvaćena. Utakmica je preračunata.",
  rejected: "Prijava odbijena.",
};

export function ReportBox({
  slot,
  answer,
  initial,
}: {
  readonly slot: number;
  readonly answer: string;
  readonly initial: ReportState;
}) {
  const [state, setState] = useState<ReportState>(initial);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const noteId = useId();

  if (state !== "none") {
    return (
      <div className={`report report--${state}`}>
        <p className="small" style={{ margin: 0 }}>
          „{answer}”: {STATUS_TEXT[state]}{" "}
          <Link href="/profil#prijave" className="report__link">
            Tvoje prijave
          </Link>
        </p>
      </div>
    );
  }

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await reportAnswerAction({ slot, note });
      if (result.ok) setState("pending");
      else setError(result.error);
    });
  };

  return (
    <div className="report">
      {open ? (
        <div className="stack-sm">
          <p className="small" style={{ margin: 0 }}>
            Prijavljuješ „<strong>{answer}</strong>” kao točan odgovor. Ako ga prihvatimo, utakmica se preračuna.
          </p>
          <label htmlFor={noteId} className="small muted">
            Objašnjenje ili izvor (nije obavezno)
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={NOTE_MAX}
            rows={2}
            className="report__note"
          />
          <div className="report__actions">
            <button type="button" className="button button--small" onClick={submit} disabled={pending}>
              {pending ? "Šaljem…" : "Pošalji prijavu"}
            </button>
            <button type="button" className="button button--quiet button--small" onClick={() => setOpen(false)}>
              Odustani
            </button>
          </div>
          {error ? (
            <p className="form-error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="report__row">
          <span className="small muted">„{answer}” nije prihvaćen.</span>
          <button type="button" className="button button--quiet button--small" onClick={() => setOpen(true)}>
            Siguran sam, prijavi odgovor
          </button>
        </div>
      )}
    </div>
  );
}
