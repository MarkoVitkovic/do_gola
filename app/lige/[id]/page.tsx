import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Avatar } from "@/components/Avatar";
import { requireUser } from "@/lib/auth";
import { plural } from "@/lib/plural";
import { formatDay, gameDay } from "@/lib/day";
import { formatScore, goalDiff, type Result } from "@/lib/game/result";
import type { Awards } from "@/lib/league/insights";
import { LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS } from "@/lib/league/schedule";
import { getLeagueDetail, type LeagueDetail, type TableRow, type TodayFixture } from "@/lib/league/service";
import { StartSeasonForm } from "../LeagueForms";
import { InviteButton, TeamAnswers } from "./LeagueClient";

export const metadata: Metadata = { title: "Liga – Do gola?" };

interface Props {
  readonly params: Promise<{ id: string }>;
}

const RESULT_LABEL: Readonly<Record<Result, string>> = { W: "P", D: "N", L: "I" };
const RESULT_TITLE: Readonly<Record<Result, string>> = { W: "pobjeda", D: "remi", L: "poraz" };

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

function members(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} član`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} člana`;
  return `${count} članova`;
}

export default async function LeaguePage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const detail = await getLeagueDetail(user.id, id);
  if (!detail) notFound();

  const { league, table, round } = detail;
  const forming = league.status === "forming";
  const myIndex = table.findIndex((row) => row.playerId === user.id);
  const me = table[myIndex];

  return (
    <div className="wide stack">
      <section className="panel league-hero" aria-labelledby="league-title">
        <div className="league-hero__top">
          <div>
            <p className="section-title">Liga</p>
            <h1 id="league-title" className="league-hero__name">
              {league.name}
            </h1>
            <p className="muted small league-hero__meta">
              {members(detail.members.length)} · osnivač {detail.ownerName} · od{" "}
              {formatDay(gameDay(new Date(league.created_at)))}
            </p>
            {/* Joining is open all season, so the invite is always on offer. */}
            {detail.members.length < LEAGUE_MAX_PLAYERS ? (
              <div className="league-hero__invite">
                <InviteButton code={league.code} leagueName={league.name} />
                <span className="muted small">
                  kod <strong className="league-hero__code">{league.code}</strong>
                </span>
              </div>
            ) : null}
          </div>
          {!forming && me ? (
            <div className="league-hero__rank" aria-label={`Tvoje mjesto: ${myIndex + 1}.`}>
              <span className="league-hero__pos">{myIndex + 1}.</span>
              <span className="muted small">
                {detail.season && round
                  ? `${detail.season.number}. sezona · ${round}/${detail.totalRounds}`
                  : "liga kreće sutra"}{" "}
                · {plural(me.points, "bod", "boda", "bodova")}
              </span>
            </div>
          ) : null}
        </div>

        {forming ? <FormingInfo detail={detail} /> : <TodayRound detail={detail} myId={user.id} />}
      </section>

      <div className="league-grid">
        <section className="panel" aria-labelledby="table-title">
          <h2 id="table-title" className="section-title">
            {forming ? "Igrači" : detail.season ? `Tablica · ${detail.season.number}. sezona` : "Tablica"}
          </h2>
          {detail.season ? (
            <p className="muted small" style={{ marginTop: 0 }}>
              Sezona traje do {formatDay(detail.season.end)}. Tada se proglašava prvak, a bodovi kreću od nule.
            </p>
          ) : null}
          <StandingsTable rows={table} myId={user.id} forming={forming} />
          {!forming ? (
            <p className="muted small table-legend">
              ▲▼ pomak od jučer · forma = zadnjih 5 dvoboja · 🔥 dana zaredom · ● odigrao danas. Dvoboj odlučuje
              gol-razlika, bodovi 3/1/0.
              {league.absence_rule === "strict" ? " Tko ne odigra, gubi s gol-razlikom −3." : " Tko ne odigra, gubi bez gol-razlike."}
            </p>
          ) : null}
        </section>

        <div className="stack">
          <section className="panel" aria-labelledby="champions-title">
            <h2 id="champions-title" className="section-title">
              Prvaci
            </h2>
            <ChampionsTable champions={detail.champions} members={detail.members} myId={user.id} forming={forming} />
          </section>

          <section className="panel" aria-labelledby="awards-title">
            <h2 id="awards-title" className="section-title">
              Nagrade dana
            </h2>
            {detail.teamDay.status === "open" ? <AwardsList awards={detail.teamDay.awards} myName={me?.name} /> : <Locked />}
          </section>

          <section className="panel" aria-labelledby="team-title">
            <h2 id="team-title" className="section-title">
              Odgovori ekipe
            </h2>
            {detail.teamDay.status === "open" ? (
              <TeamAnswers categories={detail.teamDay.categories} myId={user.id} />
            ) : (
              <Locked />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function ChampionsTable({
  champions,
  members,
  myId,
  forming,
}: {
  readonly champions: LeagueDetail["champions"];
  readonly members: LeagueDetail["members"];
  readonly myId: string;
  readonly forming: boolean;
}) {
  // Everyone is listed from day one; players without a title show 0.
  const titlesOf = new Map(champions.map((c) => [c.playerId, c]));
  const rows = [
    ...champions.map((c) => ({ id: c.playerId, name: c.name, titles: c.titles, seasons: c.seasons })),
    ...members
      .filter((m) => !titlesOf.has(m.id))
      .map((m) => ({ id: m.id, name: m.name, titles: 0, seasons: [] as readonly number[] }))
      .sort((x, y) => x.name.localeCompare(y.name, "hr")),
  ];

  return (
    <>
      <table className="champions">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Igrač</th>
            <th scope="col">Titule</th>
            <th scope="col">Sezone</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id} className={row.id === myId ? "is-me" : undefined}>
              <td>{row.titles > 0 ? `${index + 1}.` : "–"}</td>
              <td>
                {row.titles > 0 ? <span aria-hidden="true">🏆 </span> : null}
                {row.name}
              </td>
              <td>{row.titles}</td>
              <td>{row.seasons.length > 0 ? row.seasons.join(", ") : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {champions.length === 0 ? (
        <p className="muted small" style={{ marginBottom: 0 }}>
          {forming
            ? "Sezona traje 30 dana. Prvi u tablici na kraju sezone osvaja titulu. Brojanje kreće kad osnivač pokrene ligu."
            : "Prva titula se dodjeljuje kad završi prva sezona."}
        </p>
      ) : null}
    </>
  );
}

function Locked() {
  return (
    <div className="locked">
      <p className="muted small">Vidi se kad odigraš današnju utakmicu, da ti nitko ne pokvari kategorije.</p>
      <Link href="/" className="button button--inline">
        Igraj
      </Link>
    </div>
  );
}

function FormingInfo({ detail }: { readonly detail: LeagueDetail }) {
  const ready = detail.members.length >= LEAGUE_MIN_PLAYERS;
  return (
    <div className="league-hero__forming">
      <p className="section-title">Prije početka</p>
      <p style={{ marginBottom: "0.75rem" }}>
        {detail.members.length} od najviše {LEAGUE_MAX_PLAYERS} igrača.{" "}
        {ready
          ? "Liga može krenuti. Jedno kolo dnevno, sezone od 30 dana, a prvak svake sezone ide u tablicu prvaka."
          : `Za početak treba barem ${LEAGUE_MIN_PLAYERS} igrača.`}
      </p>
      {detail.isOwner && ready ? <StartSeasonForm leagueId={detail.league.id} /> : null}
      {!detail.isOwner ? <p className="muted small">Ligu pokreće osnivač.</p> : null}
    </div>
  );
}

function TodayRound({ detail, myId }: { readonly detail: LeagueDetail; readonly myId: string }) {
  const { today, todayStatus } = detail;
  if (today.length === 0) {
    return <p className="muted league-hero__today">Prvo kolo kreće sutra.</p>;
  }

  return (
    <div className="league-hero__today">
      <div className="league-hero__today-head">
        <p className="section-title">Danas · {detail.round}. kolo</p>
        <span className="muted small">
          završilo {todayStatus.finished} od {todayStatus.total}
        </span>
      </div>
      <ul className="fixtures">
        {today.map((fixture) => (
          <FixtureCard key={`${fixture.homeId}-${fixture.awayId ?? "bot"}`} fixture={fixture} myId={myId} />
        ))}
      </ul>
      {todayStatus.waiting.length > 0 ? (
        <p className="muted small" style={{ margin: "0.6rem 0 0" }}>
          Još nisu igrali: {todayStatus.waiting.join(", ")}
        </p>
      ) : null}
      <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
        Rezultat dvoboja vidi se kad oba igrača odigraju.
      </p>
    </div>
  );
}

function FixtureCard({ fixture, myId }: { readonly fixture: TodayFixture; readonly myId: string }) {
  const { score } = fixture;
  const winner =
    score === null ? null : score.homeResult === "W" ? "home" : score.homeResult === "L" ? "away" : "draw";
  const verdict =
    winner === null
      ? null
      : winner === "draw"
        ? "Remi"
        : `Pobjeda: ${(winner === "home" ? fixture.homeId : fixture.awayId) === myId ? "ti" : winner === "home" ? fixture.homeName : fixture.awayName}`;

  return (
    <li className={`fixture${fixture.involvesMe ? " is-mine" : ""}`}>
      <FixtureSide
        playerId={fixture.homeId}
        name={fixture.homeName}
        played={fixture.homePlayed}
        sideScore={score?.home ?? null}
        won={winner === "home"}
        myId={myId}
      />
      <FixtureSide
        playerId={fixture.awayId}
        name={fixture.awayName}
        played={fixture.awayPlayed}
        sideScore={score?.away ?? null}
        won={winner === "away"}
        myId={myId}
      />
      <span className="fixture__verdict">{verdict ?? "—"}</span>
    </li>
  );
}

function FixtureSide({
  playerId,
  name,
  played,
  sideScore,
  won,
  myId,
}: {
  readonly playerId: string | null;
  readonly name: string;
  readonly played: boolean;
  readonly sideScore: { readonly goalsFor: number; readonly goalsAgainst: number } | null;
  readonly won: boolean;
  readonly myId: string;
}) {
  return (
    <span className={`fixture__side${won ? " is-winner" : ""}`}>
      <Avatar id={playerId} name={name} size="sm" />
      <span className="fixture__name">{playerId === myId ? "Ti" : name}</span>
      {sideScore ? (
        <span className="fixture__score">
          {formatScore(sideScore)} <span className="muted">({signed(goalDiff(sideScore))})</span>
        </span>
      ) : (
        <span className="fixture__status muted">{played ? "odigrao" : "čeka"}</span>
      )}
    </span>
  );
}

function StandingsTable({
  rows,
  myId,
  forming,
}: {
  readonly rows: readonly TableRow[];
  readonly myId: string;
  readonly forming: boolean;
}) {
  if (forming) {
    return (
      <ul className="roster">
        {rows.map((row) => (
          <li key={row.playerId} className={row.playerId === myId ? "is-me" : undefined}>
            <Avatar id={row.playerId} name={row.name} size="sm" />
            <span>{row.playerId === myId ? `${row.name} (ti)` : row.name}</span>
            {row.streak > 0 ? <span className="muted small">🔥 {row.streak}</span> : null}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="table-wrap">
      <table className="standings">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Igrač</th>
            <th scope="col" className="hide-sm" title="Pobjede">
              P
            </th>
            <th scope="col" className="hide-sm" title="Remiji">
              N
            </th>
            <th scope="col" className="hide-sm" title="Porazi">
              I
            </th>
            <th scope="col" title="Gol-razlika">
              GR
            </th>
            <th scope="col">Bod</th>
            <th scope="col" className="hide-sm">
              Forma
            </th>
            <th scope="col" title="Dana zaredom">
              🔥
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.playerId} className={row.playerId === myId ? "is-me" : undefined}>
              <td>
                <span className="standings__pos">{index + 1}.</span>
                {row.movement !== 0 ? (
                  <span
                    className={`standings__move ${row.movement > 0 ? "is-up" : "is-down"}`}
                    title={`${row.movement > 0 ? "Gore" : "Dolje"} ${Math.abs(row.movement)} od jučer`}
                  >
                    {row.movement > 0 ? "▲" : "▼"}
                  </span>
                ) : null}
              </td>
              <td>
                <span className="standings__player">
                  <Avatar id={row.playerId} name={row.name} size="sm" />
                  <span>{row.name}</span>
                  {row.playedToday ? (
                    <span className="standings__played" title="Odigrao danas" aria-label="odigrao danas">
                      ●
                    </span>
                  ) : null}
                </span>
              </td>
              <td className="hide-sm">{row.won}</td>
              <td className="hide-sm">{row.drawn}</td>
              <td className="hide-sm">{row.lost}</td>
              <td>{signed(row.goalDiff)}</td>
              <td>
                <strong>{row.points}</strong>
              </td>
              <td className="hide-sm">
                <span className="form" aria-label={`Forma: ${row.form.map((r) => RESULT_TITLE[r]).join(", ") || "nema"}`}>
                  {row.form.map((result, i) => (
                    <span key={i} className={`form__dot form__dot--${result}`} title={RESULT_TITLE[result]}>
                      {RESULT_LABEL[result]}
                    </span>
                  ))}
                </span>
              </td>
              <td>{row.streak}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AwardsList({ awards, myName }: { readonly awards: Awards; readonly myName: string | undefined }) {
  const who = (name: string) => (name === myName ? "Ti" : name);
  const percent = (share: number) => (share < 0.01 ? "<1 %" : `${Math.round(share * 100)} %`);
  const empty = !awards.masterstroke && awards.sameMind.length === 0 && !awards.fastest && !awards.woodenLeg;

  if (empty) return <p className="muted small">Još nema nagrada. Pričekaj da odigra još netko.</p>;

  return (
    <ul className="awards">
      {awards.masterstroke ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            🎯
          </span>
          <span>
            <span className="awards__title">Majstorski potez</span>
            <strong>{who(awards.masterstroke.name)}</strong>: „{awards.masterstroke.label}”{" "}
            <span className="muted small">
              · {awards.masterstroke.prompt} · {percent(awards.masterstroke.share)} · {awards.masterstroke.meters} m
            </span>
          </span>
        </li>
      ) : null}
      {awards.sameMind.map((group) => (
        <li key={`${group.prompt}-${group.label}`}>
          <span className="awards__icon" aria-hidden="true">
            🤝
          </span>
          <span>
            <span className="awards__title">Ista misao</span>
            <strong>{group.names.map(who).join(" i ")}</strong>: „{group.label}”{" "}
            <span className="muted small">· {group.prompt}</span>
          </span>
        </li>
      ))}
      {awards.fastest ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            ⚡
          </span>
          <span>
            <span className="awards__title">Najbrži prst</span>
            <strong>{who(awards.fastest.name)}</strong>: „{awards.fastest.label}” za{" "}
            {awards.fastest.seconds.toLocaleString("hr-HR")} s <span className="muted small">· {awards.fastest.prompt}</span>
          </span>
        </li>
      ) : null}
      {awards.woodenLeg ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            🪵
          </span>
          <span>
            <span className="awards__title">Drvena noga</span>
            <strong>{awards.woodenLeg.names.map(who).join(", ")}</strong>{" "}
            <span className="muted small">
              · {awards.woodenLeg.misses} {awards.woodenLeg.misses === 1 ? "promašaj" : "promašaja"}
            </span>
          </span>
        </li>
      ) : null}
    </ul>
  );
}
