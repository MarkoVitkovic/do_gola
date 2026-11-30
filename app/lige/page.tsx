import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMyLeagues } from "@/lib/league/service";
import { CreateLeagueForm, JoinLeagueForm } from "./LeagueForms";

export const metadata: Metadata = { title: "Lige – Do gola?" };

const STATUS_LABEL = { forming: "Skuplja igrače", active: "Sezona u tijeku", finished: "Sezona završena" } as const;

export default async function LeaguesPage() {
  const user = await requireUser();
  const leagues = await listMyLeagues(user.id);

  return (
    <div className="stack">
      <h1>Lige</h1>
      {leagues.length > 0 ? (
        <ul className="history">
          {leagues.map((league) => (
            <li key={league.id}>
              <Link href={`/lige/${league.id}`}>
                <strong>{league.name}</strong>
              </Link>
              <span className="history__result muted">
                {STATUS_LABEL[league.status]}, {league.memberCount} igrača
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Još nisi ni u jednoj ligi. Pridruži se kodom od ekipe ili napravi svoju.</p>
      )}
      <JoinLeagueForm />
      <CreateLeagueForm />
    </div>
  );
}
