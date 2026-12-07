"use client";

import { useEffect } from "react";
import "./globals.css";

/** Replaces the root layout when that itself fails, so it brings its own document and styles. */
export default function GlobalError({ error, retry }: { readonly error: unknown; readonly retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="hr">
      <body>
        <title>Greška – Do gola?</title>
        <div className="shell">
          <main className="stack" style={{ paddingTop: "3rem" }}>
            <h1>Nešto je puklo</h1>
            <p className="muted">Do gola? se trenutno ne može učitati. Pokušaj ponovno za koju sekundu.</p>
            <div className="miss__actions">
              <button type="button" className="button" onClick={() => retry()}>
                Pokušaj ponovno
              </button>
              {/* A plain link: the router may be what broke. */}
              <a href="/" className="button button--quiet">
                Na naslovnicu
              </a>
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
