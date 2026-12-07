"use client";

import { useEffect, useState } from "react";
import { currentSubscription, isSwitchedOff, pushSupport, turnOff, turnOn } from "@/lib/push/client";
import { sendTestPushAction } from "./push-actions";

type Status = "loading" | "ios-install" | "unsupported" | "denied" | "off" | "on";

async function readStatus(): Promise<Status> {
  const support = pushSupport();
  if (support !== "supported") return support;
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted" || isSwitchedOff()) return "off";
  return (await currentSubscription()) ? "on" : "off";
}

export function PushReminder() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly tone: "error" | "note"; readonly text: string } | null>(null);

  useEffect(() => {
    readStatus().then(setStatus, () => setStatus("off"));
  }, []);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (error) {
      const text = error instanceof Error && error.message ? error.message : "Nije uspjelo. Pokušaj ponovno.";
      setMessage({ tone: "error", text });
    } finally {
      setBusy(false);
    }
  };

  const enable = () =>
    run(async () => {
      const permission = await turnOn();
      setStatus(permission === "granted" ? "on" : permission === "denied" ? "denied" : "off");
    });

  const disable = () =>
    run(async () => {
      await turnOff();
      setStatus("off");
      setMessage({ tone: "note", text: "Isključeno na ovom uređaju. Možeš ga ponovno uključiti kad god želiš." });
    });

  const test = () =>
    run(async () => {
      const result = await sendTestPushAction();
      if (!result.ok) throw new Error(result.error);
      setMessage({ tone: "note", text: "Poslano. Obavijest bi trebala stići za koju sekundu." });
    });

  return (
    <section className="panel" aria-labelledby="push-title">
      <details className="rules__item">
        <summary id="push-title">Podsjetnik na mobitel{status === "on" ? " · uključen" : ""}</summary>
        <div className="stack-sm" style={{ marginTop: "0.75rem" }}>
          <p className="small" style={{ margin: 0 }}>
            Navečer (oko 19 h) stiže obavijest ako taj dan još nisi odigrao. Ništa drugo ne šaljemo.
          </p>

          {status === "loading" ? <p className="muted small">Provjeravam…</p> : null}

          {status === "ios-install" ? (
            <p className="small" style={{ margin: 0 }}>
              Na iPhoneu obavijesti rade samo iz aplikacije na početnom zaslonu: u Safariju dodirni{" "}
              <strong>Dijeli</strong> → <strong>Dodaj na početni zaslon</strong>, otvori Do gola? s početnog zaslona i
              ovdje uključi podsjetnik.
            </p>
          ) : null}

          {status === "unsupported" ? (
            <p className="muted small" style={{ margin: 0 }}>
              Ovaj preglednik ne podržava obavijesti. Probaj Chrome na Androidu ili aplikaciju s početnog zaslona na
              iPhoneu.
            </p>
          ) : null}

          {status === "denied" ? (
            <p className="small" style={{ margin: 0 }}>
              Obavijesti su blokirane za ovu stranicu. Dopusti ih u postavkama preglednika (ikona lokota pokraj adrese),
              pa osvježi stranicu.
            </p>
          ) : null}

          {status === "off" ? (
            <div className="push-actions">
              <button type="button" className="button" disabled={busy} onClick={() => void enable()}>
                {busy ? "Uključujem…" : "Uključi podsjetnik"}
              </button>
            </div>
          ) : null}

          {status === "on" ? (
            <>
              <p className="small" style={{ margin: 0 }}>
                ✅ Uključeno na ovom uređaju.
              </p>
              <div className="push-actions">
                <button type="button" className="button button--quiet" disabled={busy} onClick={() => void test()}>
                  Pošalji probnu obavijest
                </button>
                <button type="button" className="button button--quiet" disabled={busy} onClick={() => void disable()}>
                  Isključi podsjetnik
                </button>
              </div>
            </>
          ) : null}

          {message ? (
            <p className={message.tone === "error" ? "form-error" : "form-note"} role="status">
              {message.text}
            </p>
          ) : null}
        </div>
      </details>
    </section>
  );
}
