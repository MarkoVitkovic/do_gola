# Do gola? – kontekst projekta

Dnevna nogometna kviz igra (inspiracija: dokle.eu, ali s vlastitom mehanikom).
Vlasnik projekta je senior software engineer. Komunikacija na hrvatskom, kod i komentari na engleskom.

## Pravila igre (dogovoreno, ne mijenjati bez pitanja)

- Svaki dan isti set za sve: 8 nogometnih kategorija, 25 sekundi po kategoriji, jedan odgovor.
- Dva poluvremena po 4 kategorije. Slotovi 1–4 i 5–8; slotovi 9 i 10 su nadoknada.
- Svaki napad kreće sa centra, 50 m do gola. Rijetkost odgovora određuje metre:
  >20 % → 10 m, 10–20 % → 18 m, 3–10 % → 28 m, 1–3 % → 40 m, <1 % → 50 m (izravno gol).
- Brzina množi metre (zaokruženo): odgovor do 5 s ×1,2, do 10 s ×1,1, sporije ×1. Mjeri server
  od `moves.served_at`.
- Samo prezime ili obrnut redoslijed imena: igra traži potvrdu („Misliš …?”). Prezime koje dijeli
  više odgovora: poruka da se napiše puno ime, kandidati se ne otkrivaju.
- 50 m = gol, lopta se vraća na centar. Na poluvremenu lopta se vraća na centar.
- Promašaj (kriv odgovor ili isteklo vrijeme, tretiraju se isto) pokreće kontru protivnika.
  Sljedeći točan odgovor zaustavlja kontru; drugi promašaj zaredom je primljen gol.
- Promašaj na zadnjoj kategoriji poluvremena → bonus pitanje (nadoknada) odlučuje kontru.
- Rezultat dana izgleda kao nogometni rezultat (npr. 2:1).

## Solo i lige

- Solo: svaki dan protiv „prosječnog igrača dana” (medijan zabijenih i primljenih golova
  završenih utakmica). Mjesečna osobna sezona, streak, usporedba s ostalima.
  Zaštita niza: jedan propušten dan u bilo kojih 7 dana ne prekida niz (i ne broji se); dva zaredom ga
  prekidaju (`streakInfo` u `lib/league/insights.ts`).
- Lige: privatne, 2–16 igrača (dvokružni ciklus od 30 kola stane u sezonu), ulazak kodom, jedno kolo dnevno. Liga traje zauvijek u sezonama od
  30 dana (`SEASON_DAYS`): unutar sezone dvokružni ciklusi se vrte u krug, na kraju sezone prvi u
  tablici je prvak (`league_seasons`, tablica prvaka), a bodovi se resetiraju. Raspored i prvaci se
  upisuju lijeno, pri otvaranju lige, s nadoknadom propuštenih dana. Kod neparnog broja jedan igrač igra protiv prosječnog igrača dana.
- Dvoboj odlučuje gol-razlika; jednaka gol-razlika je remi. Bodovi 3/1/0.
- Odsutnost: postavka lige. Strogo = poraz s gol-razlikom −3, blago = poraz bez gol-razlike.
- Rezultat dvoboja vidi se tek kad oba igrača odigraju.
- Ulazak u ligu dopušten je bilo kada. Novi igrač kreće s 0 bodova; kola do danas ostaju, a ostatak
  tekuće sezone se od sutra slaže iznova za sve članove (SQL `reschedule_league`).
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
- Prijave odgovora (`answer_reports`, `lib/reports/service.ts`): igrač nakon utakmice prijavi odbijen
  odgovor, admin (`profiles.is_admin`, postavlja se ručno SQL-om) ga na `/admin/prijave` prihvati kao novi
  odgovor ili varijantu postojećeg, ili odbije. Prihvaćanje preračunava sve završene utakmice tog dana s tim
  odgovorom (`lib/game/rescore.ts` + SQL `apply_rescore`). Admin je i igrač: prijave za današnji set vidi
  tek kad odigra.
- Shema je u `supabase/migrations/`. Nove promjene idu u novu migraciju, ne u postojeću.
  Nakon promjene sheme ažuriraj `lib/supabase/database.types.ts`.

## Naredbe

- `npm run dev`, `npm run typecheck`, `npm test`
- `npm run import-day -- <json> [YYYY-MM-DD | rezerva]` – uvoz seta (ne ispisuje sadržaj). `rezerva` sprema
  rezervni set na „parkirni” dan u 1900.; kad dan nema svoj set, prvi zahtjev ga premjesti na taj dan
  (SQL `promote_reserve_set`). Upiti preko raspona dana moraju počinjati nakon `RESERVE_LAST_DAY`.

## Stil rada

- Prije veće promjene ukratko objasni pristup i kompromise.
- Nakon promjene pokreni `npm run typecheck` i `npm test`.
- Proaktivno upozori na probleme i bolje obrasce.

## Poznata ograničenja (kandidati za sljedeće korake)

- Tablica lige računa se pri svakom otvaranju; premjestiti u noćni posao (pg_cron).
- Admin sučelje postoji samo za prijave; setovi se uvoze skriptom.
- Javne lige nisu implementirane.
- Prije lansiranja: vlastiti SMTP za Supabase Auth.
