import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { type LeagueUnread, loadUnread } from "@/lib/league/activity";
import { LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS } from "@/lib/league/schedule";
import { type LeagueCard, listMyLeagueCards } from "@/lib/league/service";
import { CreateLeagueForm, JoinLeagueForm } from "./LeagueForms";

export const metadata: Metadata = { title: "Lige – Do gola?" };

export default async function LeaguesPage() {
  const user = await requireUser();
  const [leagues, unread] = await Promise.all([listMyLeagueCards(user.id), loadUnread(user.id)]);

  return (
    <div className="wide">
      <div className="league-grid">
        <section className="panel" aria-labelledby="my-leagues">
          <h1 id="my-leagues" className="section-title">
            Tvoje lige
          </h1>
          {leagues.length > 0 ? (
            <ul className="league-cards">
              {leagues.map((league) => (
                <li key={league.id}>
                  <LeagueCardLink league={league} unread={unread[league.id]} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted" style={{ margin: "0.75rem 0 0" }}>
              Još nisi ni u jednoj ligi. Napravi svoju i pošalji link ekipi, ili upiši kod koji si dobio.
            </p>
          )}
        </section>

        <div className="stack">
          <CreateLeagueForm />
          <JoinLeagueForm />
          <section className="panel" aria-labelledby="how-leagues">
            <h2 id="how-leagues" className="section-title">
              Kako rade lige
            </h2>
            <ul className="how">
              <li>
                <span aria-hidden="true">🔗</span> Pošalji link lige. Tko ga otvori i prijavi se, ulazi u ligu.
              </li>
              <li>
                <span aria-hidden="true">🏟️</span> {LEAGUE_MIN_PLAYERS}–{LEAGUE_MAX_PLAYERS} igrača, dvokružno, jedno kolo
                dnevno. Neparan broj: jedan igra protiv prosječnog igrača dana.
              </li>
              <li>
                <span aria-hidden="true">⚽</span> Igraš običnu dnevnu utakmicu. Dvoboj odlučuje gol-razlika, bodovi 3/1/0.
              </li>
              <li>
                <span aria-hidden="true">👀</span> Kad odigraš, vidiš što su ostali odgovorili i nagrade dana.
              </li>
              <li>
                <span aria-hidden="true">➕</span> Uđi kad hoćeš: novi igrač kreće s 0 bodova, a od sutra se slaže novi
                raspored sa svima.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function unreadText(u: LeagueUnread): string {
  const parts = [
    u.messages > 0 ? `${u.messages} ${u.messages === 1 ? "nova poruka" : u.messages < 5 ? "nove poruke" : "novih poruka"}` : null,
    u.reactions > 0 ? `${u.reactions} ${u.reactions === 1 ? "reakcija" : u.reactions < 5 ? "reakcije" : "reakcija"}` : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

function LeagueCardLink({ league, unread }: { readonly league: LeagueCard; readonly unread: LeagueUnread | undefined }) {
  const forming = league.status === "forming";
  return (
    <Link href={`/lige/${league.id}`} className="league-card">
      <span className="league-card__pos">{league.position ? `${league.position}.` : "–"}</span>
      <span className="league-card__body">
        <span className="league-card__name">
          {league.name}
          {unread ? <span className="nav-dot nav-dot--inline" aria-hidden="true" /> : null}
        </span>
        {unread ? <span className="league-card__unread small">{unreadText(unread)}</span> : null}
        <span className="muted small">
          {league.memberCount} igrača
          {forming
            ? " · skuplja igrače"
            : league.leader
              ? ` · vodi ${league.leader.name} (${league.leader.points} bod)`
              : ""}
        </span>
      </span>
      <span className="league-card__side">
        {forming ? (
          <span className="muted small">prije početka</span>
        ) : (
          <>
            <strong>{league.points}</strong> <span className="muted small">bod</span>
          </>
        )}
      </span>
    </Link>
  );
}
