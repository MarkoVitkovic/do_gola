# Do gola? – popis zadataka

Označi `[x]` kad je gotovo. Radimo jedno po jedno, odozgo prema dolje.

## Sljedeće

- [x] Reset lozinke preko maila: link za reset (kod)
- [x] Reset lozinke: SMTP i predložak maila u Supabaseu (`supabase/templates/reset-password.html`)
- [x] Liga: pregled prethodnih dana: odigrana kola s rezultatima svih dvoboja, uz pitanja tog dana i sve točne odgovore (koliko je igrača dalo koji, metri). Samo pregled, bez igranja propuštenih dana
- [x] Arhiva za sve (`/arhiva`, link na početnoj): pitanja i svi odgovori proteklih dana, s tvojim rezultatom

## Sada (dogovoreno)

- [x] Promjena lozinke na profilu (uz trenutnu lozinku)
- [x] Footer: licenca / © studio firma, linkovi na privatnost, uvjete i kontakt (logo stiže naknadno)
- [x] Izjava o privatnosti (GDPR) i uvjeti korištenja
- [x] Kontakt (email firme)
- [x] Promjena imena na profilu
- [x] Upload profilne slike (Supabase Storage, smanjiti na servisu, ograničiti veličinu i tip; zamjena i brisanje)
- [x] Brisanje računa (potvrda lozinkom; anonimizacija: osobni podaci, članstva i prijave se brišu, utakmice ostaju kao „Obrisani igrač”)
- [x] Liga: najviše 16 igrača (da dvokružni ciklus stane u sezonu od 30 dana)
- [x] Demo utakmica: gumb „Demo” uvijek dostupan, uvijek isti fiksni set pitanja, može se igrati koliko god puta, ne ulazi u bodove, niz, lige ni statistiku
- [x] OG slika, ikone i manifest (link i „dodaj na početni zaslon” izgledaju kao aplikacija)
- [x] `error.tsx` i `not-found.tsx` (lijepe stranice umjesto gole Next greške)

## Prvo

- [x] Upozorenje ako nema seta za sutra + rezervni set (mehanizam; sam rezervni set još treba pripremiti i uvesti)
- [x] Vlastiti SMTP za Supabase Auth
- [x] Uključiti Google prijavu (`NEXT_PUBLIC_GOOGLE_AUTH=1`)

## Za zadržavanje igrača

- [x] Podsjetnik: web push „Danas još nisi igrao” oko 19 h (Vercel Cron), uključuje se na profilu
- [x] Zaštita niza: jedan propušten dan u 7 dana ne prekida niz (ne broji se), dva zaredom ga prekidaju
- [x] Statistika: povijest rezultata, prosjek metara, najrjeđi pogoci, učinak po kategorijama
- [x] Slika rezultata za dijeljenje: generirana kartica s rezultatom i tijekom utakmice
- [x] Chat i reakcije u ligi
- [x] Javni dnevni poredak: top 10 dana i „tvoje mjesto”

## Mehanika (za razmisliti, odlučiti na podacima)

- [ ] Izmjeriti nakon 1–2 tjedna: prosjek golova, udio remija i 0:0 (cilj 2–4 gola, < 25 % remija)
- [ ] Previše odgovora donosi 50 m i izravan gol, čak i poznati igrači. Smanjiti (npr. stroži prag za < 1 %, jači Bayesov prior dok je igrača malo, minimalan broj igrača dana prije izravnog gola)
- [ ] Šut iz daljine: s ≤ 30 m vrlo rijedak odgovor je izravno gol
- [ ] Višak metara nakon gola prenosi se u sljedeći napad
- [ ] Bonus za brzinu: pomaknuti granice (npr. 8 s / 15 s) ili ukinuti
- [ ] Solo: jasniji prikaz usporedbe s „prosječnim igračem dana”
- [ ] Liga: novi igrač kreće od sljedeće sezone umjesto usred tekuće
- [ ] Odsutnost „strogo” (−3): provjeriti s igračima je li prestrogo

## Kvaliteta setova

- [ ] Dodatna provjera postojećih setova (posebno liga i klubova) na izvorima
- [ ] Siječanj 2.–16. (pauzirano do 9. 12.) + jedan rezervni set (`import-day … rezerva`), zatim 17.–31.

## Za održavanje

- [ ] Admin sučelje za setove: uvoz, pokrivenost po danima, zamjena kategorije (sadržaj skriven od vlasnika, drugi admin)
- [x] Admin: popis svih liga (ime, osnivač, broj igrača, status, sezona, zadnja aktivnost) s ulazom u pregled lige
- [ ] Migracije preko Supabase CLI-ja
- [ ] e2e test (Playwright) za cijelu utakmicu
- [ ] Noćni posao (pg_cron) za tablice liga i prvake
- [x] Sentry ili barem Vercel Analytics (Vercel Analytics + Speed Insights; Sentry po potrebi kasnije)
- [ ] Vercel Function Region = Supabase regija (provjeriti)

## Kasnije

- [ ] Javne lige s ulaskom i ispadanjem
- [ ] Dnevni „izazov” tjedna ili tematski tjedni
- [ ] Postignuća (prvi „solo prodor”, hat-trick i slično)
- [ ] Ručni prior rijetkosti: izvoz odgovora po kategoriji, ručno upisani očekivani postoci, uvoz natrag kao Bayesov prior (`category_answers.prior_share`). Pazi: vlasnik ne smije vidjeti buduće setove, pa samo za već odigrane dane ili preko drugog admina
