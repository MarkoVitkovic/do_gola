import { ANSWER_WINDOW_MS, GOAL_DISTANCE, METER_TIERS, metersFor, SPEED_TIERS } from "@/lib/game/engine";
import { LEAGUE_MAX_PLAYERS, LEAGUE_MIN_PLAYERS } from "@/lib/league/schedule";

const SECONDS = ANSWER_WINDOW_MS / 1000;

function percent(share: number): string {
  return `${Math.round(share * 100)} %`;
}

function factor(value: number): string {
  return `×${String(value).replace(".", ",")}`;
}

/** Human label for each tier's share range, derived from METER_TIERS so it never drifts from the engine. */
function tierRange(index: number): string {
  const tier = METER_TIERS[index];
  const upper = index > 0 ? METER_TIERS[index - 1] : undefined;
  if (!tier) return "";
  if (!upper) return `više od ${percent(tier.minShare)}`;
  if (tier.minShare === 0) return `manje od ${percent(upper.minShare)}`;
  return `${percent(tier.minShare)} – ${percent(upper.minShare)}`;
}

/** A share that falls inside the tier, so metersFor() gives exactly that tier's distance. */
function shareIn(index: number): number {
  const tier = METER_TIERS[index];
  const upper = index > 0 ? METER_TIERS[index - 1] : undefined;
  if (!tier) return 1;
  return upper ? (tier.minShare + upper.minShare) / 2 : Math.min(1, tier.minShare + 0.1);
}

function metersCell(meters: number): string {
  return meters >= GOAL_DISTANCE ? "gol" : `${meters} m`;
}

export function Rules({ open = false }: { readonly open?: boolean }) {
  return (
    <section className="panel rules" aria-labelledby="rules-title">
      <p className="section-title" id="rules-title">
        Pravila igre
      </p>

      <details className="rules__item" open={open}>
        <summary>Dnevna utakmica</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">📅</span> Svaki dan svi igraju isti set: 8 kategorija u dva poluvremena po 4.
          </li>
          <li>
            <span aria-hidden="true">⏱️</span> Za svaku kategoriju imaš {SECONDS} sekundi i jedan odgovor. Timer kreće
            tek kad klikneš Igraj i teče i kad osvježiš stranicu.
          </li>
          <li>
            <span aria-hidden="true">🕛</span> Novi set kreće u ponoć (hrvatsko vrijeme).
          </li>
        </ul>
      </details>

      <details className="rules__item" open={open}>
        <summary>Napad, metri i brzina</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">⚽</span> Svaki napad kreće sa centra, do gola je {GOAL_DISTANCE} m.
          </li>
          <li>
            <span aria-hidden="true">💎</span> Točan odgovor gura loptu naprijed. Što je rjeđi (manje igrača ga je dalo),
            to ide dalje.
          </li>
          <li>
            <span aria-hidden="true">⚡</span> Brzina množi metre:{" "}
            {SPEED_TIERS.map((tier, i) => (
              <span key={tier.maxMs}>
                {i > 0 ? ", " : ""}
                do {tier.maxMs / 1000} s {factor(tier.factor)}
              </span>
            ))}
            , sporije bez bonusa.
          </li>
        </ul>
        <div className="table-wrap">
          <table className="rules__table">
            <thead>
              <tr>
                <th scope="col">Isti odgovor dalo je</th>
                <th scope="col">Potez</th>
                {SPEED_TIERS.map((tier) => (
                  <th scope="col" key={tier.maxMs}>
                    do {tier.maxMs / 1000} s
                  </th>
                ))}
                <th scope="col">sporije</th>
              </tr>
            </thead>
            <tbody>
              {METER_TIERS.map((tier, index) => (
                <tr key={tier.meters}>
                  <td>{tierRange(index)}</td>
                  <td>{tier.label}</td>
                  {SPEED_TIERS.map((speed) => (
                    <td key={speed.maxMs}>{metersCell(metersFor(shareIn(index), speed.maxMs))}</td>
                  ))}
                  <td>{metersCell(metersFor(shareIn(index)))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="how">
          <li>
            <span aria-hidden="true">🥅</span> {GOAL_DISTANCE} m je gol i lopta se vraća na centar. Na poluvremenu se
            također vraća na centar.
          </li>
        </ul>
      </details>

      <details className="rules__item" open={open}>
        <summary>Kako upisati odgovor</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">🔤</span> Kvačice i velika slova nisu bitni, a sitni tipfeler na dužem imenu se
            oprašta.
          </li>
          <li>
            <span aria-hidden="true">✍️</span> Samo prezime ili ime i prezime obrnutim redom: igra pita „Misliš …?” pa
            potvrdiš ili upišeš nešto drugo. Sat i dalje teče.
          </li>
          <li>
            <span aria-hidden="true">👥</span> Ako više odgovora ima isto prezime, igra traži puno ime i prezime. Potez
            se ne troši.
          </li>
          <li>
            <span aria-hidden="true">🚩</span> Nije ti priznat točan odgovor? Nakon utakmice otvori kategoriju i klikni
            „Siguran sam, prijavi odgovor”. Ako ga prihvatimo, utakmica se preračuna.
          </li>
        </ul>
      </details>

      <details className="rules__item" open={open}>
        <summary>Promašaj i kontra</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">❌</span> Kriv odgovor i isteklo vrijeme računaju se isto.
          </li>
          <li>
            <span aria-hidden="true">🏃</span> Promašaj pokreće kontru protivnika. Sljedeći točan odgovor je zaustavlja,
            drugi promašaj zaredom je primljen gol.
          </li>
          <li>
            <span aria-hidden="true">⏳</span> Promašaj na zadnjoj kategoriji poluvremena donosi pitanje u nadoknadi,
            koje odlučuje kontru.
          </li>
          <li>
            <span aria-hidden="true">🔢</span> Zato utakmica ima 8 pitanja, a do 2 dodatna u nadoknadi. Netko odigra 8,
            netko 9 ili 10, ovisno o tome je li promašio zadnju kategoriju poluvremena.
          </li>
        </ul>
      </details>

      <details className="rules__item" open={open}>
        <summary>Rezultat, bodovi i niz</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">🆚</span> Solo igraš protiv prosječnog igrača dana (medijan golova svih završenih
            utakmica tog dana). Dok je malo igrača, to si većinom ti, pa je često remi.
          </li>
          <li>
            <span aria-hidden="true">⚖️</span> Odlučuje gol-razlika: veća je pobjeda (3 boda), jednaka remi (1), manja
            poraz (0).
          </li>
          <li>
            <span aria-hidden="true">📈</span> Bodovi se zbrajaju u mjesečnu sezonu.
          </li>
          <li>
            <span aria-hidden="true">🔥</span> Niz broji dane zaredom u kojima si odigrao. Zaštita niza oprašta
            jedan propušten dan u tjedan dana (taj dan se ne broji), ali dva propuštena dana zaredom vraćaju niz na nulu.
          </li>
          <li>
            <span aria-hidden="true">👀</span> Nakon utakmice vidiš sve točne odgovore, koliko je igrača dalo koji i
            koliko metara donosi.
          </li>
        </ul>
      </details>

      <details className="rules__item" open={open}>
        <summary>Lige</summary>
        <ul className="how">
          <li>
            <span aria-hidden="true">🏟️</span> Privatne, {LEAGUE_MIN_PLAYERS}–{LEAGUE_MAX_PLAYERS} igrača, ulazak kodom
            ili linkom. Jedno kolo dnevno, dvokružno u krug.
          </li>
          <li>
            <span aria-hidden="true">🏆</span> Sezona traje 30 dana. Na kraju je prvak onaj tko je prvi u tablici, upisuje se
            u tablicu prvaka, a nova sezona kreće od nule.
          </li>
          <li>
            <span aria-hidden="true">⚽</span> Igraš običnu dnevnu utakmicu, a dvoboj odlučuje gol-razlika. Bodovi
            3/1/0.
          </li>
          <li>
            <span aria-hidden="true">👀</span> Rezultat dvoboja vidi se tek kad oba igrača odigraju.
          </li>
          <li>
            <span aria-hidden="true">🤖</span> Kod neparnog broja igrača jedan igra protiv prosječnog igrača dana.
          </li>
          <li>
            <span aria-hidden="true">➕</span> U ligu možeš ući bilo kada. Kreneš s 0 bodova, odigrana kola ostaju, a
            od sutra se slaže novi raspored sa svima do kraja sezone.
          </li>
        </ul>
      </details>
    </section>
  );
}
