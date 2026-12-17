import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { formatScore, type Result } from "@/lib/game/result";
import { getLeagueHistory, type HistoryDay } from "@/lib/league/service";
import { isAdmin } from "@/lib/reports/service";

export const metadata: Metadata = { title: "Prethodni dani lige – Do gola?" };

interface Props {
  readonly params: Promise<{ id: string }>;
}

const RESULT_LABEL: Readonly<Record<Result, string>> = { W: "P", D: "N", L: "I" };
const RESULT_TITLE: Readonly<Record<Result, string>> = { W: "pobjeda", D: "remi", L: "poraz" };

export default async function LeagueHistoryPage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const history =
    (await getLeagueHistory(user.id, id)) ?? ((await isAdmin(user.id)) ? await getLeagueHistory(user.id, id, true) : null);
  if (!history) notFound();

  const seasons = new Map<number, HistoryDay[]>();
  for (const day of history.days) seasons.set(day.season, [...(seasons.get(day.season) ?? []), day]);

  return (
    <div className="stack">
      <div>
        <p className="section-title">
          <Link href={`/lige/${history.league.id}`}>{history.league.name}</Link>
        </p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Prethodni dani</h1>
        <p className="muted small">Rezultati svih dvoboja, pitanja i odgovori ekipe za svako odigrano kolo.</p>
      </div>

      {history.days.length === 0 ? <p className="muted">Još nema odigranih kola.</p> : null}

      {[...seasons.entries()].map(([season, days]) => (
        <section key={season} className="panel" aria-labelledby={`season-${season}`}>
          <h2 id={`season-${season}`} className="section-title">
            {season}. sezona
          </h2>
          <ul className="history-list">
            {days.map((d) => (
              <li key={d.day}>
                <Link href={`/lige/${history.league.id}/dan/${d.day}`} className="history-row">
                  <span className="history-row__day">
                    {formatDay(d.day)} <span className="muted small">· {d.round}. kolo</span>
                  </span>
                  {d.mine ? (
                    <span className="history-row__mine">
                      <span className={`form__dot form__dot--${d.mine.result}`} title={RESULT_TITLE[d.mine.result]}>
                        {RESULT_LABEL[d.mine.result]}
                      </span>
                      <span className="small">
                        {d.mine.my ? formatScore(d.mine.my) : "nisi igrao"}{" "}
                        <span className="muted">vs {d.mine.opponentName}</span>
                      </span>
                    </span>
                  ) : (
                    <span className="muted small">bez dvoboja</span>
                  )}
                  <span aria-hidden="true" className="muted">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
