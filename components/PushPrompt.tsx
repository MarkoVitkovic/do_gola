"use client";

import { useEffect, useState } from "react";
import { dismissPrompt, isSwitchedOff, promptDismissed, pushSupport, turnOn } from "@/lib/push/client";

/** One-time offer after a finished match; the reminder then stays on until switched off on the profile. */
export function PushPrompt() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    // Browser-only checks, so they run after mount.
    setVisible(
      pushSupport() === "supported" && Notification.permission === "default" && !promptDismissed() && !isSwitchedOff(),
    );
  }, []);

  if (!visible) return null;

  const accept = async () => {
    setBusy(true);
    try {
      const permission = await turnOn();
      dismissPrompt();
      if (permission === "granted") {
        setDone("Dogovoreno: navečer te podsjetimo ako zaboraviš. Isključuje se na profilu.");
      } else {
        setVisible(false);
      }
    } catch {
      setDone("Uključivanje nije uspjelo. Probaj na profilu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel push-prompt" aria-label="Podsjetnik">
      {done ? (
        <p className="small" style={{ margin: 0 }}>
          {done}
        </p>
      ) : (
        <>
          <p style={{ margin: 0 }}>
            <strong>🔔 Da ne pukne niz?</strong> Pošaljemo ti obavijest navečer, samo ako taj dan još nisi igrao.
          </p>
          <div className="push-actions">
            <button type="button" className="button" disabled={busy} onClick={() => void accept()}>
              {busy ? "Uključujem…" : "Podsjeti me"}
            </button>
            <button
              type="button"
              className="button button--quiet"
              disabled={busy}
              onClick={() => {
                dismissPrompt();
                setVisible(false);
              }}
            >
              Ne hvala
            </button>
          </div>
        </>
      )}
    </section>
  );
}
