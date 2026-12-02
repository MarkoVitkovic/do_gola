"use client";

import { useActionState, useId, useState } from "react";
import type { ReportGroup } from "@/lib/reports/service";
import { reviewAction, type ReviewState } from "./actions";

export function ReviewCard({ group }: { readonly group: ReportGroup }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewAction, null);
  const [mode, setMode] = useState<"new" | "alias">("new");
  const id = useId();

  if (state?.ok) {
    return (
      <li className="panel review review--done">
        <p className="small" style={{ margin: 0 }}>
          {group.prompt}: <strong>{group.variants.join(" / ")}</strong>. {state.message}
        </p>
      </li>
    );
  }

  return (
    <li className="panel review">
      <p className="section-title">
        {group.day} · kategorija {group.slot} · {group.reports} {group.reports === 1 ? "prijava" : "prijave"}
      </p>
      <p className="review__prompt">{group.prompt}</p>
      <p className="review__answer">
        {group.variants.map((v) => (
          <span key={v} className="review__variant">
            {v}
          </span>
        ))}
      </p>
      {group.notes.length > 0 ? (
        <ul className="review__notes">
          {group.notes.map((note, i) => (
            <li key={i}>{note}</li>
          ))}
        </ul>
      ) : null}

      <form action={action} className="stack-sm">
        <input type="hidden" name="categoryId" value={group.categoryId} />
        <input type="hidden" name="normalized" value={group.normalized} />

        <fieldset className="review__modes">
          <legend className="sr-only">Kako prihvatiti</legend>
          <label>
            <input type="radio" name="mode" value="new" checked={mode === "new"} onChange={() => setMode("new")} /> Novi
            odgovor
          </label>
          <label>
            <input type="radio" name="mode" value="alias" checked={mode === "alias"} onChange={() => setMode("alias")} />{" "}
            Varijanta postojećeg
          </label>
        </fieldset>

        {mode === "new" ? (
          <div className="review__grid">
            <label htmlFor={`${id}-label`} className="small muted">
              Naziv
            </label>
            <input id={`${id}-label`} type="text" name="label" defaultValue={group.variants[0] ?? ""} maxLength={80} />
            <label htmlFor={`${id}-prior`} className="small muted">
              Koliko čest
            </label>
            <select id={`${id}-prior`} name="prior" defaultValue="rare">
              <option value="rare">Rijedak (0,2 %)</option>
              <option value="mid">Srednji (1 %)</option>
              <option value="common">Čest (5 %)</option>
            </select>
          </div>
        ) : (
          <div className="review__grid">
            <label htmlFor={`${id}-answer`} className="small muted">
              Odgovor
            </label>
            <select id={`${id}-answer`} name="answerId" defaultValue="">
              <option value="" disabled>
                Odaberi ({group.answers.length})
              </option>
              {group.answers.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <label htmlFor={`${id}-note`} className="small muted">
          Poruka igraču (nije obavezno)
        </label>
        <input id={`${id}-note`} type="text" name="reviewerNote" maxLength={300} />

        <div className="report__actions">
          <button type="submit" name="decision" value="approve" className="button button--small" disabled={pending}>
            Prihvati
          </button>
          <button
            type="submit"
            name="decision"
            value="reject"
            className="button button--quiet button--small"
            disabled={pending}
          >
            Odbij
          </button>
        </div>
        {state && !state.ok ? (
          <p className="form-error" role="alert" style={{ margin: 0 }}>
            {state.message}
          </p>
        ) : null}
      </form>
    </li>
  );
}
