"use client";

import { useActionState } from "react";
import { changeDisplayName, type NameFormState } from "./actions";

export function NameForm({ current }: { readonly current: string }) {
  const [state, action, pending] = useActionState<NameFormState, FormData>(changeDisplayName, {});

  return (
    <section className="panel" aria-labelledby="name-title">
      <details className="rules__item">
        <summary id="name-title">Promjena imena</summary>
        <form action={action} className="stack-sm" style={{ marginTop: "0.75rem" }}>
          <div className="field">
            <label htmlFor="display-name">Ime koje vide ostali igrači</label>
            <input
              id="display-name"
              name="name"
              type="text"
              autoComplete="nickname"
              minLength={2}
              maxLength={24}
              defaultValue={state.name ?? current}
              required
            />
          </div>
          <button type="submit" className="button" disabled={pending}>
            {pending ? "Spremam…" : "Spremi ime"}
          </button>
          {state.error ? (
            <p className="form-error" role="alert">
              {state.error}
            </p>
          ) : null}
          {state.notice ? (
            <p className="form-note" role="status">
              {state.notice}
            </p>
          ) : null}
        </form>
      </details>
    </section>
  );
}
