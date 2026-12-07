import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { formatScore, type Result } from "@/lib/game/result";
import type { PartStats, PlayerStats } from "@/lib/player-stats";
import { loadPlayerStats } from "@/lib/player-stats-service";

export const metadata: Metadata = { title: "Statistika – Do gola?" };

const RESULT_LABEL: Readonly<Record<Result, string>> = { W: "P", D: "N", L: "I" };
const RESULT_TITLE: Readonly<Record<Result, string>> = { W: "pobjeda", D: "remi", L: "poraz" };
const PART_LABEL: Readonly<Record<PartStats["part"], string>> = {
  first: "1. poluvrijeme",
  second: "2. poluvrijeme",
  stoppage: "Nadoknada",
};
const HISTORY_SHOWN = 30;

const pct = (part: number, whole: number): string => (whole === 0 ? "–" : `${Math.round((part / whole) * 100)} %`);
const one = (value: number | null): string => (value === null ? "–" : value.toLocaleString("hr", { maximumFractionDigits: 1 }));
const sharePct = (share: number): string =>
  share < 0.01 ? `${(share * 100).toLocaleString("hr", { maximumFractionDigits: 1 })} %` : `${Math.round(share * 100)} %`;

export default async function StatsPage() {
  const user = await requireUser();
  const stats = await loadPlayerStats(user.id);

  return (
    <div className="wide stack">
      <div>
        <p className="section-title">
          <Link href="/profil">Profil</Link>
        </p>
        <h1 style={{ margin: "0.2rem 0 0" }}>Statistika</h1>
        <p className="muted small">Sve odigrane dnevne utakmice, protiv prosječnog igrača dana. Demo se ne broji.</p>
      </div>

      {stats.totals.played === 0 ? (
        <p className="panel muted">Još nemaš odigranih utakmica. Statistika se puni od prve.</p>
      ) : (
        <>
          <Overview stats={stats} />
          <div className="stats-grid">
            <Tiers stats={stats} />
            <Parts parts={stats.parts} />
          </div>
          <div className="stats-grid">
            <Rarest stats={stats} />
            <History stats={stats} />
          </div>
        </>
      )}
    </div>
  );
}

function Overview({ stats }: { readonly stats: PlayerStats }) {
  const { totals, answers } = stats;
  return (
    <section className="panel" aria-labelledby="overview-title">
      <h2 id="overview-title" className="section-title">
        Ukupno
      </h2>
      <dl className="tiles tiles--4">
        <div className="tiles__item tiles__item--main">
          <dt>Utakmice</dt>
          <dd>{totals.played}</dd>
        </div>
        <div className="tiles__item">
          <dt>P / N / I</dt>
          <dd>
            {totals.won}/{totals.drawn}/{totals.lost}
          </dd>
        </div>
        <div className="tiles__item">
          <dt>Golovi</dt>
          <dd>
            {totals.goalsFor}:{totals.goalsAgainst}
          </dd>
        </div>
        <div className="tiles__item">
          <dt>Točnost</dt>
          <dd>{pct(answers.correct, answers.total)}</dd>
        </div>
      </dl>
      <dl className="tiles tiles--4" style={{ marginTop: "0.6rem" }}>
        <div className="tiles__item">
          <dt>Metri po napadu</dt>
          <dd>{one(answers.avgMeters)}</dd>
        </div>
        <div className="tiles__item">
          <dt>Metri po utakmici</dt>
          <dd>{one(answers.metersPerMatch)}</dd>
        </div>
        <div className="tiles__item">
          <dt>Prosječno vrijeme</dt>
          <dd>{answers.avgResponseMs === null ? "–" : `${one(answers.avgResponseMs / 1000)} s`}</dd>
        </div>
        <div className="tiles__item">
          <dt>Do 5 s (bonus)</dt>
          <dd>{answers.fastShare === null ? "–" : `${Math.round(answers.fastShare * 100)} %`}</dd>
        </div>
      </dl>
      <p className="muted small" style={{ marginBottom: 0 }}>
        {answers.correct} točnih, {answers.wrong} krivih, {answers.timeouts} isteklih od {answers.total} kategorija.
        {answers.counterStops > 0
          ? ` ${answers.counterStops}× zaustavljena kontra (ne donosi metre, ne ulazi u prosjek).`
          : ""}
        {stats.bestWin
          ? ` Najuvjerljivija pobjeda: ${formatScore(stats.bestWin)} (${formatDay(stats.bestWin.day)}).`
          : ""}
      </p>
    </section>
  );
}

function Tiers({ stats }: { readonly stats: PlayerStats }) {
  const max = Math.max(1, ...stats.tiers.map((t) => t.count));
  return (
    <section className="panel" aria-labelledby="tiers-title">
      <h2 id="tiers-title" className="section-title">
        Kakve odgovore pogađaš
      </h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        Točni odgovori po rijetkosti: od čestih (kratki pas) do onih koje gotovo nitko nije dao (solo prodor).
      </p>
      <ul className="stat-bars">
        {stats.tiers.map((t) => (
          <li key={t.label} title={`${t.label}: ${t.count} (${pct(t.count, stats.answers.correct)})`}>
            <span className="stat-bars__label">
              {t.label} <span className="muted">· {t.meters} m</span>
            </span>
            <span className="stat-bars__track" aria-hidden="true">
              <span className="stat-bars__fill" style={{ width: `${(t.count / max) * 100}%` }} />
            </span>
            <span className="stat-bars__value">{t.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Parts({ parts }: { readonly parts: readonly PartStats[] }) {
  return (
    <section className="panel" aria-labelledby="parts-title">
      <h2 id="parts-title" className="section-title">
        Točnost po dijelu utakmice
      </h2>
      <ul className="stat-bars">
        {parts.map((p) => {
          const share = p.answered === 0 ? 0 : p.correct / p.answered;
          return (
            <li key={p.part} title={`${PART_LABEL[p.part]}: ${p.correct} od ${p.answered}`}>
              <span className="stat-bars__label">{PART_LABEL[p.part]}</span>
              <span className="stat-bars__track" aria-hidden="true">
                <span className="stat-bars__fill" style={{ width: `${share * 100}%` }} />
              </span>
              <span className="stat-bars__value">{pct(p.correct, p.answered)}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ marginBottom: 0 }}>
        Kategorije još nemaju oznaku vrste, pa se učinak dijeli po dijelu utakmice.
      </p>
    </section>
  );
}

function Rarest({ stats }: { readonly stats: PlayerStats }) {
  return (
    <section className="panel" aria-labelledby="rarest-title">
      <h2 id="rarest-title" className="section-title">
        Najrjeđi pogoci
      </h2>
      {stats.rarest.length === 0 ? (
        <p className="muted small">Još nema točnih odgovora.</p>
      ) : (
        <ol className="rarest">
          {stats.rarest.map((r) => (
            <li key={`${r.day}-${r.prompt}`}>
              <span className="rarest__answer">{r.label}</span>
              <span className="rarest__meta">
                {sharePct(r.share)} igrača · {r.meters > 0 ? `${r.meters} m` : "zaustavljena kontra"}
              </span>
              <span className="muted small">
                {r.prompt} · {formatDay(r.day)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function History({ stats }: { readonly stats: PlayerStats }) {
  const shown = stats.history.slice(0, HISTORY_SHOWN);
  return (
    <section className="panel" aria-labelledby="history-title">
      <h2 id="history-title" className="section-title">
        Povijest rezultata
      </h2>
      <ul className="history-list">
        {shown.map((h) => (
          <li key={h.day}>
            <Link href={`/arhiva/${h.day}`} className="history-row">
              <span className="history-row__day">{formatDay(h.day)}</span>
              <span className="history-row__mine">
                <span className={`form__dot form__dot--${h.result}`} title={RESULT_TITLE[h.result]}>
                  {RESULT_LABEL[h.result]}
                </span>
                <span className="small">
                  {formatScore(h)}
                  {h.benchmark ? <span className="muted"> vs {formatScore(h.benchmark)}</span> : null}
                </span>
              </span>
              <span aria-hidden="true" className="muted">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {stats.history.length > HISTORY_SHOWN ? (
        <p className="muted small" style={{ marginBottom: 0 }}>
          Prikazano zadnjih {HISTORY_SHOWN} od {stats.history.length}. Starije su u <Link href="/arhiva">arhivi</Link>.
        </p>
      ) : null}
    </section>
  );
}
