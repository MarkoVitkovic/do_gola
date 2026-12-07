"use client";

import { useActionState, useState } from "react";
import {
  type AuthFormState,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../auth-actions";

type Mode = "signin" | "signup" | "reset";

/** On once the Google provider is configured in that environment's Supabase project. */
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

export function LoginForms({ next }: { readonly next: string }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [signInState, signInAction, signingIn] = useActionState<AuthFormState, FormData>(signInWithEmail, {});
  const [signUpState, signUpAction, signingUp] = useActionState<AuthFormState, FormData>(signUpWithEmail, {});

  const [resetState, resetAction, resetting] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});

  const state = mode === "signin" ? signInState : mode === "signup" ? signUpState : resetState;
  const pending = mode === "signin" ? signingIn : mode === "signup" ? signingUp : resetting;
  const action = mode === "signin" ? signInAction : mode === "signup" ? signUpAction : resetAction;

  return (
    <div className="panel">
      {GOOGLE_ENABLED ? (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            {/* Google's "Sign in with Google" light theme: official G mark, colours and wording. */}
            <button type="submit" className="gsi-button">
              <svg className="gsi-button__logo" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>Nastavi s Googleom</span>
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
        {mode === "reset" ? (
          <p className="small muted" style={{ marginTop: 0 }}>
            Poslat ćemo ti link za postavljanje nove lozinke.
          </p>
        ) : (
          <div className="field">
            <label htmlFor="password">Lozinka</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={8}
              required
            />
          </div>
        )}
        <button type="submit" className="button" disabled={pending}>
          {mode === "signin" ? "Prijavi se" : mode === "signup" ? "Napravi račun" : "Pošalji link"}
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
