import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privatnost – Do gola?" };

export default function PrivacyPage() {
  const mail = <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;
  return (
    <article className="panel legal">
      <h1>Izjava o privatnosti</h1>
      <p className="muted small">Zadnja izmjena: {LEGAL.updated}</p>

      <h2>Tko obrađuje podatke</h2>
      <p>
        Igru „Do gola?” vodi {LEGAL.company} (voditelj obrade). Za sva pitanja o podacima piši na {mail}.
      </p>

      <h2>Koje podatke prikupljamo</h2>
      <ul>
        <li>
          <strong>Račun:</strong> email adresa, ime koje prikazuješ u igri i slika profila (s Google računa ili ona koju sam učitaš; spremamo je smanjenu, bez metapodataka poput lokacije).
          Lozinku čuva pružatelj prijave isključivo u kriptiranom obliku; mi je ne vidimo.
        </li>
        <li>
          <strong>Igra:</strong> odgovori koje upišeš, vrijeme odgovora, rezultati utakmica, niz, članstva u ligama,
          poruke i reakcije u ligi (vide ih samo članovi te lige) i prijave odgovora.
        </li>
        <li>
          <strong>Tehnički:</strong> kolačići za prijavu (sesija), kolačić demo utakmice i postavka zvuka spremljena
          u tvom pregledniku. Ne koristimo kolačiće za oglase ni praćenje. Posjete brojimo anonimno preko Vercel Analyticsa i Speed Insightsa, bez kolačića i bez povezivanja s tvojim računom.
        </li>
        <li>
          <strong>Obavijesti (ako ih uključiš):</strong> adresa za slanje obavijesti koju izda tvoj preglednik (Google,
          Apple ili Mozilla) i datum zadnjeg podsjetnika. Brišemo je kad isključiš podsjetnik ili obrišeš račun.
        </li>
      </ul>

      <h2>Zašto i na kojoj osnovi</h2>
      <p>
        Podatke koristimo samo da bi igra radila: prijava, bodovanje, lige, statistika dana i ispravljanje odgovora.
        Pravna osnova je izvršenje usluge koju koristiš (čl. 6. st. 1. t. (b) GDPR-a). Podatke ne prodajemo i ne
        koristimo za oglašavanje.
      </p>

      <h2>Tko vidi tvoje podatke</h2>
      <ul>
        <li>Ostali igrači vide tvoje ime, sliku profila, niz i rezultate (u ligi, na dnevnom poretku i u usporedbama).</li>
        <li>Statistika odgovora (koliko je igrača dalo koji odgovor) prikazuje se samo zbirno, bez imena.</li>
        <li>Tvoj email ne vidi nitko od igrača.</li>
        <li>
          Pružatelji infrastrukture koji podatke obrađuju u naše ime: Supabase (baza i prijava) i Vercel (hosting).
          Ako se podaci prenose izvan EU-a, prijenos se temelji na standardnim ugovornim klauzulama.
        </li>
      </ul>

      <h2>Koliko dugo</h2>
      <p>
        Podatke čuvamo dok imaš račun. Račun možeš sam obrisati na profilu, uz potvrdu lozinkom. Tada se brišu email,
        lozinka, poveznica s Googleom, ime, slika profila, članstva u ligama, poruke i reakcije u ligama te prijave odgovora. Odigrane utakmice ostaju
        anonimno, pod imenom „Obrisani igrač”, da se rezultati ostalih igrača i zbirna statistika ne bi mijenjali, i
        više se ne mogu povezati s tobom.
      </p>

      <h2>Tvoja prava</h2>
      <p>
        Imaš pravo na pristup, ispravak, brisanje, ograničenje obrade i prenosivost podataka te pravo na prigovor. Za
        bilo što od toga piši na {mail}. Ime, sliku i lozinku možeš promijeniti, a račun obrisati i sam na profilu. Ako smatraš da kršimo propise, možeš podnijeti prigovor Agenciji za zaštitu
        osobnih podataka (azop.hr).
      </p>

      <h2>Dob</h2>
      <p>Igra je namijenjena osobama starijima od 16 godina.</p>
    </article>
  );
}
