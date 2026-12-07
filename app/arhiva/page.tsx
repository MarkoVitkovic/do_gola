import type { Metadata } from "next";
import Link from "next/link";
import { listArchiveDays } from "@/lib/archive";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { formatScore } from "@/lib/game/result";

export const metadata: Metadata = { title: "Prethodni dani – Do gola?" };

export default async function ArchivePage() {
  const user = await requireUser();
  const days = await listArchiveDays(user.id);

  return (
    <div className="stack">
      <div>
        <p className="section-title">Arhiva</p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Prethodni dani</h1>
        <p className="muted small">Pitanja i svi točni odgovori proteklih dana. Današnji dan dolazi sutra.</p>
      </div>

      {days.length === 0 ? (
        <p className="muted">Još nema proteklih dana.</p>
      ) : (
        <ul className="history-list panel">
          {days.map((d) => (
            <li key={d.day}>
              <Link href={`/arhiva/${d.day}`} className="history-row">
                <span className="history-row__day">{formatDay(d.day)}</span>
                <span className={d.mine ? "history-row__score" : "muted small"}>
                  {d.mine ? formatScore(d.mine) : "nisi igrao"}
                </span>
                <span aria-hidden="true" className="muted">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
