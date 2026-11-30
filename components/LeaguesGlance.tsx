import Link from "next/link";
import type { LeagueGlance } from "@/lib/game/view";
import { RESULT_WORD } from "@/app/igra/format";

export function LeaguesGlance({ leagues }: { readonly leagues: readonly LeagueGlance[] }) {
  return (
    <section className="panel panel--accent" aria-labelledby="glance-leagues">
      <h2 id="glance-leagues" className="section-title">
        Lige
      </h2>
      {leagues.length > 0 ? (
        <ul className="glance__leagues">
          {leagues.map((league) => (
            <li key={league.id}>
              <Link href={`/lige/${league.id}`} className="glance__name">
                {league.name}
              </Link>
              <span className="glance__pos">
                {league.position === null ? "čeka start" : `${league.position}. / ${league.size}`}
              </span>
              {league.todayDuel ? (
                <span className="muted small glance__duel">
                  Danas protiv: {league.todayDuel.opponent}
                  {" · "}
                  {league.todayDuel.result ? RESULT_WORD[league.todayDuel.result] : "čeka se rezultat"}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Nisi ni u jednoj ligi.</p>
      )}
      <Link href="/lige" className="glance__all">
        Sve lige i nova liga →
      </Link>
    </section>
  );
}
