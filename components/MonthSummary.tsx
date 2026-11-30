import type { MonthGlance } from "@/lib/game/view";
import { plural } from "@/lib/plural";

/** Solo "season" of the current month against prosječni igrač dana. */
export function MonthSummary({ month, streak }: { readonly month: MonthGlance; readonly streak: number }) {
  return (
    <section className="panel" aria-labelledby="month-title">
      <h2 id="month-title" className="section-title">
        Ovaj mjesec protiv prosječnog igrača
      </h2>
      <dl className="tiles">
        <div className="tiles__item tiles__item--main">
          <dt>Bodovi</dt>
          <dd>{month.points}</dd>
        </div>
        <div className="tiles__item">
          <dt>Pobjede</dt>
          <dd>{month.won}</dd>
        </div>
        <div className="tiles__item">
          <dt>Remiji</dt>
          <dd>{month.drawn}</dd>
        </div>
        <div className="tiles__item">
          <dt>Porazi</dt>
          <dd>{month.lost}</dd>
        </div>
        <div className="tiles__item">
          <dt>Niz</dt>
          <dd>
            {streak}
            <span aria-hidden="true"> 🔥</span>
          </dd>
        </div>
      </dl>
      <p className="muted small" style={{ margin: "0.6rem 0 0" }}>
        {month.played === 0
          ? "Ovaj mjesec još nemaš odigranih utakmica."
          : `${plural(month.points, "bod", "boda", "bodova")} iz ${plural(month.played, "utakmice", "utakmice", "utakmica")}. Pobjeda 3, remi 1.`}
      </p>
    </section>
  );
}
