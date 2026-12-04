# Do gola?

Dnevna nogometna kviz igra. Svaki dan 8 kategorija, 25 sekundi po kategoriji.
Što je odgovor rjeđi, to lopta ide dalje prema golu. Igra se solo protiv
„prosječnog igrača dana” ili u ligi s dvokružnim sustavom.

Stack: Next.js 16 (App Router), Supabase (Postgres + Auth), Vercel.

## Postavljanje

### 1. Supabase projekt

1. Napravi projekt na [supabase.com](https://supabase.com) (Free plan je dovoljan).
2. **SQL Editor** → zalijepi i pokreni redom sve datoteke iz `supabase/migrations/`
   (`0001_init.sql`, `0002_grants.sql`, …).
3. **Project Settings → API**: kopiraj Project URL, publishable key i secret key.

### 2. Prijava (Auth)

**Authentication → URL Configuration**

- Site URL: `http://localhost:3000` (kasnije produkcijska domena)
- Redirect URLs: `http://localhost:3000/auth/callback` i `https://<tvoja-domena>/auth/callback`

**Authentication → Sign In / Providers**

- Email: uključen. Za lokalni razvoj možeš isključiti „Confirm email”.
- Google: u [Google Cloud Console](https://console.cloud.google.com/apis/credentials) napravi
  OAuth Client ID (tip *Web application*). Authorized redirect URI je
  `https://<project-ref>.supabase.co/auth/v1/callback`. Client ID i secret upiši u Supabase.

Napomena: besplatni Supabase email ima nizak limit slanja. Prije lansiranja postavi
vlastiti SMTP (Authentication → Emails → SMTP).

### 3. Lokalno

```bash
cp .env.example .env.local   # upiši vrijednosti iz koraka 1
npm install
npm run import-day -- data/primjer-dan.json 2026-11-28   # testni set za današnji datum
npm run dev
```

Testni set namjerno nema nogometnih pitanja (boje, voće…), da možeš isprobati
igru bez da vidiš prave kategorije.

### 4. Vercel

Importaj repozitorij, dodaj iste četiri varijable okruženja (`NEXT_PUBLIC_SITE_URL`
postavi na produkcijsku domenu) i dodaj produkcijski callback u Supabase Redirect URLs.

## Naredbe

| Naredba | Što radi |
|---|---|
| `npm run dev` | Razvojni server |
| `npm run typecheck` | TypeScript provjera |
| `npm test` | Unit testovi (engine, matching, raspored, tablica) |
| `npm run import-day -- <json> [datum]` | Uvoz dnevnog seta |

## Format dnevnog seta

Točno 10 kategorija: slotovi 1–4 su 1. poluvrijeme, 5–8 2. poluvrijeme,
9 i 10 nadoknada (igraju se samo nakon promašaja na zadnjoj kategoriji poluvremena).

```json
{
  "day": "2026-12-01",
  "categories": [
    {
      "slot": 1,
      "prompt": "…",
      "answers": [
        { "label": "Luka Modrić", "aliases": ["Modrić"], "prior": 0.3 },
        { "label": "…" }
      ]
    }
  ]
}
```

`prior` je procjena koliki će udio igrača dati taj odgovor. Koristi se dok se ne skupe
stvarni podaci (vidi `lib/game/rarity.ts`). Bez njega vrijedi `1 / broj odgovora`.

Skripta ne ispisuje kategorije ni odgovore, pa set može uvesti netko drugi, a ti i dalje igraš.

## Arhitektura

- **Sva logika igre je na serveru.** Klijent šalje samo tekst odgovora. Točni odgovori
  (`category_answers`) nemaju RLS politike, pa ih preglednik nikad ne može pročitati.
- **Timer se mjeri na serveru.** `moves.served_at` zapisuje se kad se kategorija prvi put
  prikaže i ne resetira se osvježavanjem. Odgovor nakon 25 s + 2 s tolerancije je promašaj.
- **Potez je atomaran.** `record_move` u jednoj transakciji zapisuje potez i novo stanje
  utakmice; dvostruki submit ne može odigrati isti slot dvaput.
- **Engine je čista funkcija** (`lib/game/engine.ts`), pokrivena testovima.
- **Rijetkost** je Bayesovski izglađen udio (`lib/game/rarity.ts`), pa prvi igrači dana
  ne dobivaju besmislene rezultate.
- **Tablica lige** računa se iz kola prije današnjeg dana. Napuštena utakmica odigra se
  do kraja kao istek vremena.

## Poznata ograničenja i sljedeći koraci

- Tablica se računa pri svakom otvaranju lige. Kod većeg broja igrača premjestiti u
  noćni posao (`pg_cron`) i spremati gotove retke.
- Status lige ne prelazi automatski u `finished`; prikaz to rješava po datumu.
- Nema promjene imena ni brisanja računa iz aplikacije.
- Nema admin sučelja; setovi se uvoze skriptom.
- Javne lige s ulaskom i ispadanjem nisu implementirane.
