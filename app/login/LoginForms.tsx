"use client";

import { useActionState, useState } from "react";
import {
  type AuthFormState,
  resetForgottenPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../auth-actions";

type Mode = "signin" | "signup" | "reset";

/** Google sign-in is wired up but the OAuth provider isn't configured in Supabase yet. Flip to re-enable. */
const GOOGLE_ENABLED = false;

export function LoginForms({ next }: { readonly next: string }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [signInState, signInAction, signingIn] = useActionState<AuthFormState, FormData>(signInWithEmail, {});
  const [signUpState, signUpAction, signingUp] = useActionState<AuthFormState, FormData>(signUpWithEmail, {});

  const [resetState, resetAction, resetting] = useActionState<AuthFormState, FormData>(resetForgottenPassword, {});

  const state = mode === "signin" ? signInState : mode === "signup" ? signUpState : resetState;
  const pending = mode === "signin" ? signingIn : mode === "signup" ? signingUp : resetting;
  const action = mode === "signin" ? signInAction : mode === "signup" ? signUpAction : resetAction;

  return (
    <div className="panel">
      {GOOGLE_ENABLED ? (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button type="submit" className="button button--quiet">
              Nastavi s Google računom
            </button>
          </form>

          <div className="divider">ili emailom</div>
        </>
      ) : null}

      <form key={mode} action={action} noValidate>
        <input type="hidden" name="next" value={next} />
        {mode === "signup" ? (
          <div className="field">
            <label htmlFor="displayName">Ime u ligi</label>
            <input id="displayName" name="displayName" type="text" autoComplete="nickname" maxLength={24} required />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">{mode === "reset" ? "Nova lozinka" : "Lozinka"}</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            minLength={8}
            required
          />
        </div>
        {mode === "reset" ? (
          <div className="field">
            <label htmlFor="confirm">Ponovi novu lozinku</label>
            <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </div>
        ) : null}
        <button type="submit" className="button" disabled={pending}>
          {mode === "signin" ? "Prijavi se" : mode === "signup" ? "Napravi račun" : "Postavi novu lozinku"}
        </button>
        {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
        {state.notice ? <p className="form-note" role="status">{state.notice}</p> : null}
      </form>

      {mode === "signin" ? (
        <p className="forgot small muted">
          <button type="button" className="link-button" onClick={() => setMode("reset")}>
            Zaboravio si lozinku?
          </button>
        </p>
      ) : null}

      <p className="small muted" style={{ marginTop: "1rem", marginBottom: 0 }}>
        {mode === "signin" ? "Nemaš račun? " : mode === "signup" ? "Već imaš račun? " : "Sjetio si se? "}
        <button type="button" className="link-button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Registriraj se" : "Prijavi se"}
        </button>
      </p>
    </div>
  );
}
