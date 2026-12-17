import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formatDay, gameDay } from "@/lib/day";
import { TOTAL_SLOTS } from "@/lib/game/engine";
import { isAdmin } from "@/lib/reports/service";
import { loadSetCoverage } from "@/lib/sets";

export const metadata: Metadata = { title: "Admin – Do gola?" };

export default async function AdminPage() {
  const user = await requireUser();
  // 404 rather than 403: don't advertise that an admin area exists.
  if (!(await isAdmin(user.id))) notFound();

  const { days, reserves } = await loadSetCoverage();
  const today = gameDay();
  const firstGap = days.find((d) => d.slots < TOTAL_SLOTS);

  return (
    <div className="stack">
      <div>
        <p className="section-title">Admin</p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Setovi, lige i prijave</h1>
      </div>

      <section className="panel" aria-labelledby="coverage-title">
        <h2 id="coverage-title" className="section-title">
          Pokrivenost setova · sljedećih {days.length} dana
        </h2>
        <p className="small" style={{ marginTop: 0 }}>
          {firstGap ? (
            <>
              Prvi dan bez seta: <strong>{formatDay(firstGap.day)}</strong>.
            </>
          ) : (
            <>Svi dani imaju set.</>
          )}{" "}
          Rezervnih setova: <strong>{reserves}</strong>
          {reserves === 0 ? <span className="coverage__bad"> · uvezi barem jedan</span> : null}
        </p>
        <ul className="coverage">
          {days.map((d) => {
            const state = d.slots >= TOTAL_SLOTS ? "ok" : d.slots === 0 ? "missing" : "partial";
            return (
              <li key={d.day} className={`coverage__day coverage__day--${state}`}>
                <span>
                  {formatDay(d.day)}
                  {d.day === today ? <span className="muted"> · danas</span> : null}
                </span>
                <span>{state === "ok" ? "✓" : state === "missing" ? "nema seta" : `${d.slots}/${TOTAL_SLOTS}`}</span>
              </li>
            );
          })}
        </ul>
        <p className="muted small" style={{ marginBottom: 0 }}>
          Samo brojevi, bez sadržaja. Rezervni set uvoziš s <code>npm run import-day -- set.json rezerva</code>; igra ga
          sama uzme za dan koji nema svoj set.
        </p>
      </section>

      <Link href="/admin/lige" className="panel archive-link">
        <span>Sve lige</span>
        <span className="muted small">popis, aktivnost, ulaz u pregled →</span>
      </Link>

      <Link href="/admin/prijave" className="panel archive-link">
        <span>Prijave odgovora</span>
        <span className="muted small">pregled i preračun →</span>
      </Link>
    </div>
  );
}
