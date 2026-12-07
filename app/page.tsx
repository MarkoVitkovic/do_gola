import Link from "next/link";
import { LeaguesGlance } from "@/components/LeaguesGlance";
import { MonthSummary } from "@/components/MonthSummary";
import { Pitch } from "@/components/Pitch";
import { Rules } from "@/components/Rules";
import { getSessionUser } from "@/lib/auth";
import { formatDay, gameDay } from "@/lib/day";
import { loadPlayerGlance } from "@/lib/game/insights-service";
import { loadGame, peekToday } from "@/lib/game/service";
import { Game } from "./igra/Game";
import { PlayGate } from "./PlayGate";

/** The home page is the game: play it if you haven't, otherwise see today's result. */
export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) return <Landing />;

  // peekToday is read-only: opening the home page must never start a category timer.
  const status = await peekToday(user.id);

  if (status === "finished") {
    const view = await loadGame(user.id);
    return (
      <div className="stack">
        <Game key={view.day} initialView={view} />
        <ArchiveLink />
      </div>
    );
  }

  const glance = await loadPlayerGlance(user.id);
  const extras = (
    <>
      <MonthSummary month={glance.month} streak={glance.streak} />
      <LeaguesGlance leagues={glance.leagues} />
      <ArchiveLink />
      <DemoLink />
      <Rules />
    </>
  );

  if (status === "no_set") {
    return (
      <div className="stack">
        <div>
          <p className="section-title">{formatDay(gameDay())}</p>
          <h1 style={{ marginTop: "0.25rem" }}>Danas nema utakmice</h1>
        </div>
        <p className="muted">Set kategorija još nije objavljen. Novi set kreće u ponoć.</p>
        {extras}
      </div>
    );
  }

  return (
    <PlayGate inProgress={status === "in_progress"} overline={formatDay(gameDay())}>
      {extras}
    </PlayGate>
  );
}

function ArchiveLink() {
  return (
    <Link href="/arhiva" className="panel archive-link">
      <span>
        <span aria-hidden="true">📅</span> Prethodni dani
      </span>
      <span className="muted small">pitanja i svi odgovori →</span>
    </Link>
  );
}

function DemoLink() {
  return (
    <Link href="/demo" className="panel archive-link">
      <span>
        <span aria-hidden="true">🎮</span> Demo utakmica
      </span>
      <span className="muted small">uvijek ista pitanja, igraj koliko želiš →</span>
    </Link>
  );
}

function Landing() {
  return (
    <div className="stack">
      <h1>Što rjeđi odgovor, to bliže golu.</h1>
      <Pitch ball={32} phase="attack" />
      <p>
        Svaki dan 8 nogometnih kategorija i 25 sekundi za svaku. Čest odgovor je kratki pas, rijedak probija linije,
        a brz odgovor nosi loptu dalje. Promašaj otvara kontru, a dva zaredom znače primljen gol.
      </p>
      <p>Igraj sam protiv prosječnog igrača dana ili skupi ekipu u ligu s tablicom i kolima.</p>
      <div className="demo-start">
        <Link href="/login" className="button">
          Igraj današnju utakmicu
        </Link>
        <Link href="/demo" className="button button--quiet">
          Isprobaj demo
        </Link>
      </div>
      <Rules />
    </div>
  );
}
