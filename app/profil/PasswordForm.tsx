"use client";

import { useActionState, useEffect, useRef } from "react";
import { type AuthFormState, changePassword, requestPasswordReset } from "../auth-actions";

export function PasswordForm({ hasPassword, email }: { readonly hasPassword: boolean; readonly email: string | null }) {
  if (!hasPassword) return <SetPasswordByEmail email={email} />;
  return <ChangePassword />;
}

/** Google-only accounts have no current password: the reset link proves the email instead. */
function SetPasswordByEmail({ email }: { readonly email: string | null }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});
  return (
    <section className="panel" aria-labelledby="password-title">
      <details className="rules__item">
        <summary id="password-title">Lozinka</summary>
        <form action={action} className="stack-sm" style={{ marginTop: "0.75rem" }}>
          <p className="small" style={{ margin: 0 }}>
            Prijavljuješ se Googleom pa nemaš lozinku. Ako želiš ulaziti i emailom, poslat ćemo ti link za postavljanje
            lozinke{email ? ` na ${email}` : ""}.
          </p>
          <input type="hidden" name="email" value={email ?? ""} />
          <button type="submit" className="button" disabled={pending || !email}>
            {pending ? "Šaljem…" : "Pošalji link"}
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

function ChangePassword() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(changePassword, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.notice) formRef.current?.reset();
  }, [state]);

  return (
    <section className="panel" aria-labelledby="password-title">
      <details className="rules__item">
        <summary id="password-title">Promjena lozinke</summary>
        <form ref={formRef} action={action} className="stack-sm" style={{ marginTop: "0.75rem" }}>
          <div className="field">
            <label htmlFor="current-password">Trenutna lozinka</label>
            <input id="current-password" name="current" type="password" autoComplete="current-password" required />
          </div>
          <div className="field">
            <label htmlFor="new-password">Nova lozinka</label>
            <input
              id="new-password"
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Ponovi novu lozinku</label>
            <input
              id="confirm-password"
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          </div>
          <button type="submit" className="button" disabled={pending}>
            {pending ? "Spremam…" : "Promijeni lozinku"}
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
