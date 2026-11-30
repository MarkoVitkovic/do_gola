import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { listMyLeagues } from "@/lib/league/service";
import { soloSummary } from "@/lib/stats";
import { Pitch } from "@/components/Pitch";

export default async function HomePage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="stack">
        <h1>Što rjeđi odgovor, to bliže golu.</h1>
        <Pitch ball={32} phase="attack" />
        <p>
          Svaki dan 8 nogometnih kategorija i 20 sekundi za svaku. Čest odgovor je kratki pas, rijedak probija linije.
          Promašaj otvara kontru, a dva zaredom znače primljen gol.
        </p>
        <p>Igraj sam protiv prosječnog igrača dana ili skupi ekipu u ligu s tablicom i kolima.</p>
        <Link href="/login" className="button">
          Igraj današnju utakmicu
        </Link>
      </div>
    );
  }

  const [solo, leagues] = await Promise.all([soloSummary(user.id), listMyLeagues(user.id)]);

  return (
    <div className="stack">
      <h1>{solo.playedToday ? "Današnja je odigrana" : "Današnja utakmica čeka"}</h1>
      <Link href="/igra" className="button">
        {solo.playedToday ? "Pogledaj rezultat" : "Igraj"}
      </Link>

      <section className="panel">
        <h2>Ovaj mjesec</h2>
        <p style={{ marginBottom: 0 }}>
          {solo.points} bodova iz {solo.played} utakmica protiv prosječnog igrača dana: {solo.won} pobjeda, {solo.drawn}{" "}
          remija, {solo.lost} poraza.
          {solo.streak > 1 ? ` Igraš ${solo.streak} dana zaredom.` : ""}
        </p>
      </section>

      <section>
        <h2>Tvoje lige</h2>
        {leagues.length > 0 ? (
          <ul className="history">
            {leagues.map((league) => (
              <li key={league.id}>
                <Link href={`/lige/${league.id}`}>{league.name}</Link>
                <span className="history__result muted">{league.memberCount} igrača</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            Nisi ni u jednoj ligi. <Link href="/lige">Pridruži se ili napravi svoju.</Link>
          </p>
        )}
      </section>
    </div>
  );
}
