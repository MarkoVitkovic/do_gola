import type { Metadata } from "next";
import Link from "next/link";
import { MissScene } from "@/components/MissScene";

export const metadata: Metadata = { title: "Stranica ne postoji – Do gola?" };

export default function NotFound() {
  return (
    <MissScene code="404" title="Lopta je otišla pored gola" pitchLabel="Pored gola" tone="wide">
      <p className="muted" style={{ marginBottom: 0 }}>
        Ova stranica ne postoji, ili je link zastario. Ako je to bio dan iz arhive ili liga, možda još nije odigran ili
        nisi član.
      </p>
      <div className="miss__actions">
        <Link href="/" className="button">
          Na naslovnicu
        </Link>
        <Link href="/arhiva" className="button button--quiet">
          Prethodni dani
        </Link>
        <Link href="/lige" className="button button--quiet">
          Lige
        </Link>
      </div>
    </MissScene>
  );
}
