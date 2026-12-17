import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Avatar } from "@/components/Avatar";
import { DayAnswers } from "@/components/DayAnswers";
import { DayNav } from "@/components/DayNav";
import { requireUser } from "@/lib/auth";
import { formatDay, isIsoDay } from "@/lib/day";
import { formatScore, type Score } from "@/lib/game/result";
import { markLeagueSeen } from "@/lib/league/activity";
import type { ReactionCount } from "@/lib/league/chat-core";
import { type AvatarMap, getLeagueDay, type PastFixture } from "@/lib/league/service";
import { isAdmin } from "@/lib/reports/service";
import { AwardsList } from "../../Awards";
import { TeamAnswers } from "../../LeagueClient";
import { Reactions } from "../../Reactions";

export const metadata: Metadata = { title: "Kolo lige – Do gola?" };

interface Props {
  readonly params: Promise<{ id: string; day: string }>;
}

export default async function LeagueDayPage({ params }: Props) {
  const user = await requireUser();
  const { id, day } = await params;
  if (!z.uuid().safeParse(id).success || !isIsoDay(day)) notFound();

  const view =
    (await getLeagueDay(user.id, id, day)) ?? ((await isAdmin(user.id)) ? await getLeagueDay(user.id, id, day, true) : null);
  if (!view) notFound();
  // Reactions on this day's duels are read here (a push for one links straight to this page).
  if (view.viewerIsMember) await markLeagueSeen(user.id, id);
  const myName = view.fixtures.flatMap((f) => [
    f.homeId === user.id ? f.homeName : null,
    f.awayId === user.id ? f.awayName : null,
  ]).find((n) => n !== null) ?? undefined;

  return (
    <div className="wide stack">
      <section className="panel" aria-labelledby="day-title">
        <p className="section-title">
          <Link href={`/lige/${view.league.id}`}>{view.league.name}</Link> ·{" "}
          <Link href={`/lige/${view.league.id}/povijest`}>prethodni dani</Link>
        </p>
        <h1 id="day-title" style={{ margin: "0.2rem 0 0.25rem" }}>
          {view.round}. kolo
        </h1>
        <p className="muted small" style={{ marginTop: 0 }}>
          {formatDay(view.day)} · {view.season}. sezona
        </p>
        <ul className="fixtures">
          {view.fixtures.map((f) => (
            <PastFixtureRow
              key={f.id}
              fixture={f}
              myId={user.id}
              avatars={view.avatars}
              leagueId={view.league.id}
              reactions={view.viewerIsMember ? (view.reactions[f.id] ?? []) : null}
            />
          ))}
        </ul>
        <DayNav base={`/lige/${view.league.id}/dan`} previousDay={view.previousDay} nextDay={view.nextDay} />
      </section>

      <div className="league-grid">
        <section className="panel" aria-labelledby="answers-title">
          <h2 id="answers-title" className="section-title">
            Pitanja i svi odgovori
          </h2>
          <p className="muted small" style={{ marginTop: 0 }}>
            Postotak je udio svih igrača tog dana, ne samo lige.
          </p>
          <DayAnswers categories={view.answers} />
        </section>

        <div className="stack">
          <section className="panel" aria-labelledby="awards-title">
            <h2 id="awards-title" className="section-title">
              Nagrade dana
            </h2>
            <AwardsList awards={view.awards} myName={myName} />
          </section>

          <section className="panel" aria-labelledby="team-title">
            <h2 id="team-title" className="section-title">
              Odgovori ekipe
            </h2>
            {view.team.length > 0 ? (
              <TeamAnswers categories={view.team} myId={user.id} avatars={view.avatars} />
            ) : (
              <p className="muted small">Tog dana nitko iz lige nije igrao.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function PastFixtureRow({
  fixture,
  myId,
  avatars,
  leagueId,
  reactions,
}: {
  readonly fixture: PastFixture;
  readonly myId: string;
  readonly avatars: AvatarMap;
  readonly leagueId: string;
  /** null: an admin who isn't in the league; reactions belong to the members. */
  readonly reactions: readonly ReactionCount[] | null;
}) {
  const verdict =
    fixture.home === null && fixture.away === null
      ? "Nitko nije igrao"
      : fixture.homeResult === "D"
      ? "Remi"
      : `Pobjeda: ${
          fixture.homeResult === "W"
            ? fixture.homeId === myId
              ? "ti"
              : fixture.homeName
            : fixture.awayId === myId
              ? "ti"
              : fixture.awayName
        }`;

  return (
    <li className={`fixture${fixture.involvesMe ? " is-mine" : ""}`}>
      <Side id={fixture.homeId} name={fixture.homeName} score={fixture.home} won={fixture.homeResult === "W"} myId={myId} src={avatars[fixture.homeId]} />
      <Side id={fixture.awayId} name={fixture.awayName} score={fixture.away} won={fixture.homeResult === "L"} myId={myId} src={fixture.awayId ? avatars[fixture.awayId] : undefined} />
      <span className="fixture__verdict">{verdict}</span>
      {reactions ? <Reactions leagueId={leagueId} fixtureId={fixture.id} initial={reactions} /> : null}
    </li>
  );
}

function Side({
  id,
  name,
  score,
  won,
  myId,
  src,
}: {
  readonly src: string | undefined;
  readonly id: string | null;
  readonly name: string;
  readonly score: Score | null;
  readonly won: boolean;
  readonly myId: string;
}) {
  return (
    <span className={`fixture__side${won ? " is-winner" : ""}`}>
      <Avatar id={id} name={name} src={src} size="sm" />
      <span className="fixture__name">{id === myId ? "Ti" : name}</span>
      {score ? (
        <span className="fixture__score">{formatScore(score)}</span>
      ) : (
        <span className="fixture__status muted">nije igrao</span>
      )}
    </span>
  );
}
