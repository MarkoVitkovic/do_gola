# Do gola? – kontekst projekta

Dnevna nogometna kviz igra (inspiracija: dokle.eu, ali s vlastitom mehanikom).
Vlasnik projekta je senior software engineer. Komunikacija na hrvatskom, kod i komentari na engleskom.

## Pravila igre (dogovoreno, ne mijenjati bez pitanja)

- Svaki dan isti set za sve: 8 nogometnih kategorija, 20 sekundi po kategoriji, jedan odgovor.
- Dva poluvremena po 4 kategorije. Slotovi 1–4 i 5–8; slotovi 9 i 10 su nadoknada.
- Svaki napad kreće sa centra, 50 m do gola. Rijetkost odgovora određuje metre:
  >20 % → 5 m, 10–20 % → 10 m, 3–10 % → 18 m, 1–3 % → 28 m, <1 % → 40 m.
- 50 m = gol, lopta se vraća na centar. Na poluvremenu lopta se vraća na centar.
- Promašaj (kriv odgovor ili isteklo vrijeme, tretiraju se isto) pokreće kontru protivnika.
  Sljedeći točan odgovor zaustavlja kontru; drugi promašaj zaredom je primljen gol.
- Promašaj na zadnjoj kategoriji poluvremena → bonus pitanje (nadoknada) odlučuje kontru.
- Rezultat dana izgleda kao nogometni rezultat (npr. 2:1).

## Solo i lige

- Solo: svaki dan protiv „prosječnog igrača dana” (medijan zabijenih i primljenih golova
  završenih utakmica). Mjesečna osobna sezona, streak, usporedba s ostalima.
- Lige: privatne, 6–20 igrača, ulazak kodom, dvokružni sustav, jedno kolo dnevno,
  sezona 2 × (N − 1) dana. Kod neparnog broja jedan igrač igra protiv prosječnog igrača dana.
- Dvoboj odlučuje gol-razlika; jednaka gol-razlika je remi. Bodovi 3/1/0.
- Odsutnost: postavka lige. Strogo = poraz s gol-razlikom −3, blago = poraz bez gol-razlike.
- Rezultat dvoboja vidi se tek kad oba igrača odigraju.
- Ulazak usred sezone nije dopušten; čeka se sljedeća sezona.
- Kasnije (nije u MVP-u): javne lige s ulaskom i ispadanjem, opcija preuzimanja mjesta igrača.
- Samo nogomet. Drugi sportovi nisu u planu.

## KRITIČNO: vlasnik je i igrač

Vlasnik projekta igra igru i ne smije unaprijed znati setove ni točne odgovore.
- Nikad ne ispisuj, ne citiraj i ne sažimaj sadržaj stvarnih dnevnih setova (JSON datoteke
  sa setovima osim `data/primjer-dan.json`) ni sadržaj tablica `categories` i `category_answers`.
- Ako trebaš raditi sa setovima, radi sa strukturom i validacijom, ne sa sadržajem.
- Testni podaci moraju biti ne-nogometni (kao u `data/primjer-dan.json`).
- Ne predlaži nogometne kategorije u razgovoru s vlasnikom.

## Stack

- Next.js 16 App Router (koristi `proxy.ts`, ne `middleware.ts`; `params` i `cookies()` su async).
  Prije pisanja Next koda pročitaj relevantni vodič u `node_modules/next/dist/docs/`.
- Supabase: Postgres + Auth (Google i email/lozinka). Free plan za MVP.
- Vercel za hosting.
- Strict TypeScript, zod na granicama, vitest za testove.

## Arhitektura i invarijante

- Sva logika igre je na serveru. Klijent šalje samo tekst odgovora i slot.
- `categories` i `category_answers` nemaju RLS politike; čita ih samo server preko secret ključa
  (`lib/supabase/admin.ts`). Točni odgovori nikad ne smiju doći do klijenta.
- Timer se mjeri na serveru preko `moves.served_at`; ne resetira se osvježavanjem.
  Tolerancija za mrežu je 2 s.
- Potez se zapisuje atomarno preko SQL funkcije `record_move`.
- Engine (`lib/game/engine.ts`) je čista funkcija; promjene pravila idu tamo i u testove.
- Rijetkost je Bayesovski izglađena (`lib/game/rarity.ts`) da riješi hladni start.
- Dan igre je po vremenskoj zoni Europe/Zagreb (`lib/day.ts`).
- Shema je u `supabase/migrations/`. Nove promjene idu u novu migraciju, ne u postojeću.
  Nakon promjene sheme ažuriraj `lib/supabase/database.types.ts`.

## Naredbe

- `npm run dev`, `npm run typecheck`, `npm test`
- `npm run import-day -- <json> [YYYY-MM-DD]` – uvoz seta (ne ispisuje sadržaj)

## Stil rada

- Prije veće promjene ukratko objasni pristup i kompromise.
- Nakon promjene pokreni `npm run typecheck` i `npm test`.
- Proaktivno upozori na probleme i bolje obrasce.

## Poznata ograničenja (kandidati za sljedeće korake)

- Tablica lige računa se pri svakom otvaranju; premjestiti u noćni posao (pg_cron).
- Status lige ne prelazi automatski u `finished`.
- Nema promjene imena ni brisanja računa.
- Nema admin sučelja; setovi se uvoze skriptom.
- Javne lige nisu implementirane.
- Prije lansiranja: vlastiti SMTP za Supabase Auth.
