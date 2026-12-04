import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Uvjeti korištenja – Do gola?" };

export default function TermsPage() {
  return (
    <article className="panel legal">
      <h1>Uvjeti korištenja</h1>
      <p className="muted small">Zadnja izmjena: {LEGAL.updated}</p>

      <h2>Usluga</h2>
      <p>
        „Do gola?” je besplatna dnevna nogometna kviz igra koju vodi {LEGAL.company} Korištenjem igre prihvaćaš ove
        uvjete i <Link href="/privatnost">izjavu o privatnosti</Link>.
      </p>

      <h2>Fer igra</h2>
      <ul>
        <li>Jedan račun po osobi.</li>
        <li>Zabranjeni su automatizirani alati, skripte i iskorištavanje grešaka u igri.</li>
        <li>Ime u igri ne smije biti uvredljivo ni lažno predstavljati drugu osobu.</li>
        <li>Račun koji krši ova pravila možemo ograničiti ili obrisati.</li>
      </ul>

      <h2>Sadržaj</h2>
      <p>
        Pitanja i odgovore slažemo pažljivo, ali mogu sadržavati greške ili biti nepotpuni. Odbijen točan odgovor
        možeš prijaviti nakon utakmice; ako ga prihvatimo, rezultat se preračuna. Pravila, bodovanje i setove možemo
        mijenjati.
      </p>
      <p>
        Imena igrača, klubova i natjecanja pripadaju njihovim vlasnicima i koriste se samo u informativne svrhe. Igra
        nije povezana ni s jednim klubom, savezom ni natjecanjem.
      </p>

      <h2>Autorska prava</h2>
      <p>
        Igra, njezin dizajn, mehanika i sadržaj zaštićeni su. © {new Date().getFullYear()} {LEGAL.company} Sva prava
        pridržana.
      </p>

      <h2>Odgovornost</h2>
      <p>
        Igra se pruža „kakva jest”, bez jamstva neprekidnog rada. Ne odgovaramo za gubitak rezultata, niza ili bodova
        zbog tehničkih problema.
      </p>

      <h2>Kontakt</h2>
      <p>
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
      </p>
    </article>
  );
}
