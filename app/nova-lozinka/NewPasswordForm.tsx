"use client";

import { useActionState } from "react";
import { type AuthFormState, setNewPassword } from "../auth-actions";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(setNewPassword, {});

  return (
    <form action={action} className="panel" noValidate>
      <div className="field">
        <label htmlFor="password">Nova lozinka</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="field">
        <label htmlFor="confirm">Ponovi novu lozinku</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <button type="submit" className="button" disabled={pending}>
        {pending ? "Spremam…" : "Spremi lozinku"}
      </button>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
