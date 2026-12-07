"use client";

import { useActionState } from "react";
import { type AuthFormState, deleteMyAccount } from "../auth-actions";

export function DeleteAccountForm({ hasPassword }: { readonly hasPassword: boolean }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(deleteMyAccount, {});

  return (
    <section className="panel danger-zone" aria-labelledby="delete-title">
      <details className="rules__item">
        <summary id="delete-title">Brisanje računa</summary>
        <form action={action} className="stack-sm" style={{ marginTop: "0.75rem" }}>
          <p className="small" style={{ margin: 0 }}>
            Brišu se tvoj email, lozinka, ime, slika i prijave odgovora te izlaziš iz svih liga. Lige koje si
            osnovao preuzima sljedeći član. Odigrane utakmice ostaju anonimno, pod imenom „Obrisani igrač”, da
            ostalima ne nestanu rezultati. <strong>Ovo se ne može poništiti.</strong>
          </p>
          {hasPassword ? (
            <div className="field">
              <label htmlFor="delete-secret">Lozinka</label>
              <input id="delete-secret" name="secret" type="password" autoComplete="current-password" required />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="delete-secret">Za potvrdu upiši svoju email adresu</label>
              <input id="delete-secret" name="secret" type="email" autoComplete="off" required />
            </div>
          )}
          <label className="check">
            <input type="checkbox" name="confirm" required /> Razumijem, obriši moj račun zauvijek.
          </label>
          <button type="submit" className="button button--danger" disabled={pending}>
            {pending ? "Brišem…" : "Obriši račun"}
          </button>
          {state.error ? (
            <p className="form-error" role="alert">
              {state.error}
            </p>
          ) : null}
        </form>
      </details>
    </section>
  );
}
