import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import type { LeagueHealth } from "@/lib/league/admin-overview";
import { loadLeagueOverview } from "@/lib/league/admin-overview-service";
import { isAdmin } from "@/lib/reports/service";

export const metadata: Metadata = { title: "Sve lige – Admin – Do gola?" };

const HEALTH: Readonly<Record<LeagueHealth, { readonly label: string; readonly title: string }>> = {
  active: { label: "aktivna", title: "Netko je danas igrao ili pisao" },
  quiet: { label: "tiha", title: "Aktivnost u zadnjih 7 dana, ali ne danas" },
  dormant: { label: "uspavana", title: "Bez aktivnosti 7 i više dana" },
  forming: { label: "skuplja igrače", title: "Sezona još nije krenula" },
};

export default async function AdminLeaguesPage() {
  const user = await requireUser();
  // 404 rather than 403: don't advertise that an admin area exists.
  if (!(await isAdmin(user.id))) notFound();

  const { today, leagues } = await loadLeagueOverview();
  const count = (h: LeagueHealth) => leagues.filter((l) => l.health === h).length;
  const players = leagues.reduce((sum, l) => sum + l.members, 0);

  return (
    <div className="wide stack">
      <div>
        <p className="section-title">
          <Link href="/admin">Admin</Link>
        </p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Sve lige</h1>
        <p className="muted small">
          {leagues.length} liga · {players} članstava · aktivnih danas {count("active")}, tihih {count("quiet")},
          uspavanih {count("dormant")}, u nastajanju {count("forming")}. Chat i reakcije vide samo članovi; ovdje je
          samo broj poruka.
        </p>
      </div>

      {leagues.length === 0 ? (
        <p className="panel muted">Još nema nijedne lige.</p>
      ) : (
        <section className="panel" aria-label="Popis liga">
          <div className="table-scroll">
            <table className="admin-leagues">
              <thead>
                <tr>
                  <th scope="col">Liga</th>
                  <th scope="col">Osnivač</th>
                  <th scope="col" className="num">
                    Igrača
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Sezona</th>
                  <th scope="col" className="num">
                    Danas
                  </th>
                  <th scope="col">Zadnja aktivnost</th>
                  <th scope="col" className="num">
                    Poruka
                  </th>
                  <th scope="col">Osnovana</th>
                </tr>
              </thead>
              <tbody>
                {leagues.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link href={`/lige/${l.id}`} className="admin-leagues__name">
                        {l.name}
                      </Link>
                      <span className="muted small admin-leagues__code">
                        {l.code} · {l.strict ? "strogo" : "blago"}
                      </span>
                    </td>
                    <td>{l.ownerName}</td>
                    <td className="num">{l.members}</td>
                    <td>
                      <span className={`health health--${l.health}`} title={HEALTH[l.health].title}>
                        {HEALTH[l.health].label}
                      </span>
                    </td>
                    <td>{l.season ? `${l.season}.${l.seasonEnd ? ` · do ${formatDay(l.seasonEnd)}` : ""}` : "–"}</td>
                    <td className="num">{l.forming ? "–" : `${l.playedToday}/${l.members}`}</td>
                    <td>{l.lastActivity ? (l.lastActivity === today ? "danas" : formatDay(l.lastActivity)) : "–"}</td>
                    <td className="num">{l.messages}</td>
                    <td>{formatDay(l.createdDay)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
