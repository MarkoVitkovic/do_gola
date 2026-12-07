"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MissScene } from "@/components/MissScene";

export default function ErrorPage({ error, retry }: { readonly error: unknown; readonly retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Server errors arrive with a digest that matches the Vercel log line; the message itself is hidden in production.
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <MissScene code="Greška" title="Nešto je puklo u obrani" pitchLabel="Kontra" tone="counter">
      <p className="muted" style={{ marginBottom: 0 }}>
        Stranica se nije uspjela učitati. Ako si bio usred utakmice, ne brini: timer i potezi čuvaju se na serveru, pa
        ništa nije izgubljeno.
      </p>
      <div className="miss__actions">
        <button type="button" className="button" onClick={() => retry()}>
          Pokušaj ponovno
        </button>
        <Link href="/" className="button button--quiet">
          Na naslovnicu
        </Link>
      </div>
      {digest ? <p className="muted small" style={{ marginBottom: 0 }}>Oznaka greške: {digest}</p> : null}
    </MissScene>
  );
}
