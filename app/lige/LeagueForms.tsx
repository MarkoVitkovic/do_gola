"use client";

import { useActionState } from "react";
import { createLeagueAction, joinLeagueAction, type LeagueFormState, startSeasonAction } from "./actions";

export function JoinLeagueForm() {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(joinLeagueAction, {});
  return (
    <form action={action} className="panel" noValidate>
      <h2 className="section-title form-title">Imaš kod?</h2>
      <div className="field">
        <label htmlFor="code">Kod lige</label>
        <input id="code" name="code" type="text" maxLength={6} autoCapitalize="characters" autoComplete="off" required />
      </div>
      <button type="submit" className="button" disabled={pending}>
        Pridruži se
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function CreateLeagueForm() {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(createLeagueAction, {});
  return (
    <form action={action} className="panel" noValidate>
      <h2 className="section-title form-title">Nova liga</h2>
      <div className="field">
        <label htmlFor="name">Ime lige</label>
        <input id="name" name="name" type="text" maxLength={40} required />
      </div>
      <div className="field">
        <label htmlFor="absenceRule">Ako netko ne odigra dan</label>
        <select id="absenceRule" name="absenceRule" defaultValue="strict">
          <option value="strict">Poraz 0:3, gol-razlika −3</option>
          <option value="lenient">Poraz bez gol-razlike</option>
        </select>
      </div>
      <button type="submit" className="button" disabled={pending}>
        Napravi ligu
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}

/** One-click join from an invite link; the code travels as a hidden field. */
export function InviteJoinForm({ code }: { readonly code: string }) {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(joinLeagueAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="code" value={code} />
      <button type="submit" className="button" disabled={pending}>
        Uđi u ligu
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function StartSeasonForm({ leagueId }: { readonly leagueId: string }) {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(startSeasonAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="leagueId" value={leagueId} />
      <button type="submit" className="button" disabled={pending}>
        Pokreni sezonu od sutra
      </button>
      {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
    </form>
  );
}
