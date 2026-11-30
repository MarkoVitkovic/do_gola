import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { formatDay, gameDay } from "@/lib/day";
import { formatScore } from "@/lib/game/result";
import { LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS } from "@/lib/league/schedule";
import { getLeagueDetail } from "@/lib/league/service";
import { StartSeasonForm } from "../LeagueForms";

export const metadata: Metadata = { title: "Liga – Do gola?" };

interface Props {
  readonly params: Promise<{ id: string }>;
}

export default async function LeaguePage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const detail = await getLeagueDetail(user.id, id);
  if (!detail) notFound();

  const { league, isOwner, members, standings, today, round, totalRounds } = detail;
  const seasonOver = league.season_end !== null && gameDay() > league.season_end;

  return (
    <div className="stack">
      <div>
        <h1>{league.name}</h1>
        {league.status === "forming" ? (
          <p className="muted">
            Skuplja igrače: {members.length} od najviše {LEAGUE_MAX_PLAYERS}. Sezona može krenuti s barem{" "}
            {LEAGUE_MIN_PLAYERS}.
          </p>
        ) : seasonOver ? (
          <p className="muted">Sezona je završila {league.season_end ? formatDay(league.season_end) : ""}</p>
        ) : (
          <p className="muted">
            {round ? `${round}. kolo od ${totalRounds}` : "Sezona počinje sutra"}
            {league.season_end ? `, kraj ${formatDay(league.season_end)}` : ""}
          </p>
        )}
      </div>

      {league.status === "forming" ? (
        <div className="panel">
          <p style={{ marginBottom: "0.25rem" }}>Kod za pridruživanje</p>
          <p className="code" style={{ marginBottom: isOwner ? "1rem" : 0 }}>
            {league.code}
          </p>
          {isOwner ? <StartSeasonForm leagueId={league.id} /> : null}
        </div>
      ) : null}

      {today.length > 0 ? (
        <section>
          <h2>Današnje kolo</h2>
          <ul className="history">
            {today.map((fixture) => (
              <li key={`${fixture.homeName}-${fixture.awayName}`}>
                <span style={{ fontWeight: fixture.involvesMe ? 700 : 400 }}>
                  {fixture.homeName} – {fixture.awayName}
                </span>
                <span className="history__result">
                  {fixture.score ? `${formatScore(fixture.score.home)} / ${formatScore(fixture.score.away)}` : "Čeka"}
                </span>
              </li>
            ))}
          </ul>
          <p className="small muted">Rezultat dvoboja vidi se kad oba igrača odigraju. Odlučuje gol-razlika.</p>
        </section>
      ) : null}

      <section>
        <h2>Tablica</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Igrač</th>
                <th scope="col" title="Odigrano">
                  U
                </th>
                <th scope="col" title="Pobjede">
                  P
                </th>
                <th scope="col" title="Remiji">
                  N
                </th>
                <th scope="col" title="Porazi">
                  I
                </th>
                <th scope="col" title="Gol-razlika">
                  GR
                </th>
                <th scope="col">Bod</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, index) => (
                <tr key={row.playerId} className={row.playerId === user.id ? "is-me" : undefined}>
                  <td>{index + 1}</td>
                  <td>{row.name}</td>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.drawn}</td>
                  <td>{row.lost}</td>
                  <td>{row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}</td>
                  <td>
                    <strong>{row.points}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
