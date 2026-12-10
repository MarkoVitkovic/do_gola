"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DayLeaderboard } from "@/components/DayLeaderboard";
import { LeaguesGlance } from "@/components/LeaguesGlance";
import { PushPrompt } from "@/components/PushPrompt";
import { MonthSummary } from "@/components/MonthSummary";
import { Scoreboard } from "@/components/Scoreboard";
import { formatDay } from "@/lib/day";
import { clampGoalDiff, type CategoryInsight, type DayInsights, type GoalDiffBucket } from "@/lib/game/insights";
import { formatScore, goalDiff } from "@/lib/game/result";
import type { BenchmarkView, GameView, MoveView, PlayerGlance, ReportState } from "@/lib/game/view";
import {
  formatGoalDiff,
  formatPercent,
  isFirstHalf,
  moveEmoji,
  outcomeShort,
  outcomeTitle,
  players,
  RESULT_WORD,
} from "./format";
import { AnswerList } from "./AnswerList";
import { MatchFlow } from "./MatchFlow";
import { ReportBox } from "./ReportBox";

type FinishedView = Extract<GameView, { status: "finished" }>;

/** "Sjetio se samo jedan" only means something once enough players have answered. */
const LONE_ANSWER_MIN_CORRECT = 10;
const CROWD_TOP = 3;

export function Finished({ view }: { readonly view: FinishedView }) {
  const { state, benchmark, history, insights, glance } = view;
  const bySlot = new Map(insights.categories.map((c) => [c.slot, c]));

  return (
    <div className="stack">
      <Scoreboard
        goalsFor={state.goalsFor}
        goalsAgainst={state.goalsAgainst}
        meta={view.demo ? "Kraj demo utakmice" : "Kraj utakmice"}
      />
      {view.demo ? <DemoOutro /> : null}
      <MatchFlow history={history} />
      <DuelCard mine={state} benchmark={benchmark} />
      {view.demo ? null : <PushPrompt />}
      <StandingCard insights={insights} />
      {view.leaderboard ? <DayLeaderboard board={view.leaderboard} provisional /> : null}
      {view.demo ? null : <ShareCard view={view} />}
      <section aria-labelledby="moves-title">
        <h2 id="moves-title" className="section-title">
          Tvoji potezi
        </h2>
        <p className="muted small">Klikni kategoriju za sve točne odgovore, koliko je igrača dalo koji i koliko metara donosi.</p>
        <ul className="moves">
          {history.map((move) => (
            <MoveItem key={move.slot} move={move} insight={bySlot.get(move.slot)} report={view.reports[move.slot]} />
          ))}
        </ul>
      </section>
      <CrowdPanel categories={insights.categories} />
      {view.demo ? null : <GlanceFooter glance={glance} />}
    </div>
  );
}

function DuelCard({ mine, benchmark }: { readonly mine: FinishedView["state"]; readonly benchmark: BenchmarkView }) {
  return (
    <section className={`panel duel duel--${benchmark.result}`} aria-labelledby="duel-title">
      <div className="duel__head">
        <h2 id="duel-title" className="section-title">
          Dvoboj dana
        </h2>
        <span className="duel__verdict">{RESULT_WORD[benchmark.result]}</span>
      </div>
      <div className="duel__rows">
        <div className="duel__row">
          <span>Ti</span>
          <span className="duel__score">{formatScore(mine)}</span>
          <span className="duel__diff">{formatGoalDiff(goalDiff(mine))}</span>
        </div>
        <div className="duel__row">
          <span>Prosječni igrač dana</span>
          <span className="duel__score">{formatScore(benchmark)}</span>
          <span className="duel__diff">{formatGoalDiff(goalDiff(benchmark))}</span>
        </div>
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>
        Odlučuje gol-razlika.{" "}
        {benchmark.provisional
          ? `Privremeno, prema ${benchmark.sample} ${benchmark.sample === 1 ? "odigranoj utakmici" : "odigranih utakmica"}. Konačno u ponoć.`
          : `Prema ${benchmark.sample} ${benchmark.sample === 1 ? "odigranoj utakmici" : "odigranih utakmica"}.`}
      </p>
    </section>
  );
}

function StandingCard({ insights }: { readonly insights: DayInsights }) {
  const { standing, histogram, myGoalDiff } = insights;
  const myBucket = clampGoalDiff(myGoalDiff);

  return (
    <section className="panel" aria-labelledby="standing-title">
      <h2 id="standing-title" className="standing__title">
        {standing.betterThanPercent === null ? (
          "Prvi si danas završio"
        ) : (
          <>
            Bolji od <span className="led">{standing.betterThanPercent} %</span> igrača
          </>
        )}
      </h2>
      <p className="muted small">
        {standing.betterThanPercent === null
          ? "Usporedba se puni kako igraju ostali."
          : `Gol-razlika svih ${standing.players} današnjih utakmica.`}
      </p>
      <Histogram buckets={histogram} myBucket={myBucket} />
      <ul className="legend" aria-label="Legenda">
        <li>
          <span className="legend__swatch legend__swatch--behind" /> {standing.behind} iza tebe
        </li>
        {standing.level > 0 ? (
          <li>
            <span className="legend__swatch legend__swatch--me" /> {standing.level} kao ti
          </li>
        ) : null}
        <li>
          <span className="legend__swatch legend__swatch--ahead" /> {standing.ahead} ispred tebe
        </li>
      </ul>
    </section>
  );
}

function Histogram({ buckets, myBucket }: { readonly buckets: readonly GoalDiffBucket[]; readonly myBucket: number }) {
  const max = Math.max(1, ...buckets.map((b) => b.players));

  return (
    <figure className="histogram">
      <div className="histogram__plot" aria-hidden="true">
        {buckets.map((bucket) => {
          const side = bucket.goalDiff < myBucket ? "behind" : bucket.goalDiff > myBucket ? "ahead" : "me";
          const height = bucket.players === 0 ? 0 : Math.max((bucket.players / max) * 100, 4);
          return (
            <div
              key={bucket.goalDiff}
              className="histogram__col"
              tabIndex={0}
              data-tip={`Gol-razlika ${bucket.label}: ${players(bucket.players)}`}
            >
              {side === "me" ? <span className="histogram__you">TI</span> : null}
              <div className={`histogram__bar histogram__bar--${side}`} style={{ height: `${height}%` }} />
            </div>
          );
        })}
      </div>
      <div className="histogram__axis" aria-hidden="true">
        {buckets.map((bucket) => (
          <span key={bucket.goalDiff}>{bucket.label}</span>
        ))}
      </div>
      <figcaption className="muted small">Gol-razlika</figcaption>
      <table className="sr-only">
        <caption>Broj igrača po gol-razlici</caption>
        <thead>
          <tr>
            <th scope="col">Gol-razlika</th>
            <th scope="col">Igrača</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.goalDiff}>
              <td>
                {bucket.label}
                {bucket.goalDiff === myBucket ? " (ti)" : ""}
              </td>
              <td>{bucket.players}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function MoveItem({
  move,
  insight,
  report,
}: {
  readonly move: MoveView;
  readonly insight: CategoryInsight | undefined;
  readonly report: ReportState | undefined;
}) {
  const tone = outcomeTitle(move).tone;
  const shown = move.matchedLabel ?? move.answer ?? "Bez odgovora";
  const typed = move.matchedLabel && move.answer && move.answer !== move.matchedLabel ? move.answer : null;

  return (
    <li>
      <details className="move">
        <summary className="move__summary">
          <span className="move__emoji" aria-hidden="true">
            {moveEmoji(move)}
          </span>
          <span className="move__text">
            <span className="move__prompt">{move.prompt}</span>
            <span className={`move__answer${move.matchedLabel ? "" : " move__answer--wrong"}`}>{shown}</span>
            {typed ? <span className="move__typed">upisano: {typed}</span> : null}
          </span>
          <span className={`move__result move__result--${tone}`}>{outcomeShort(move)}</span>
        </summary>
        {report && move.answer ? <ReportBox slot={move.slot} answer={move.answer} initial={report} /> : null}
        {insight ? <AnswerList insight={insight} /> : null}
      </details>
    </li>
  );
}

function buildShareText(view: FinishedView, origin: string): string {
  const { state, history, insights } = view;
  const half = (first: boolean) =>
    history
      .filter((m) => isFirstHalf(m.slot) === first)
      .map(moveEmoji)
      .join("");
  const lines = [
    `Do gola? · ${formatDay(view.day)}`,
    `⚽ Ti ${formatScore(state)} Gosti`,
    insights.standing.betterThanPercent === null ? null : `📊 Bolji od ${insights.standing.betterThanPercent} % igrača`,
    "",
    `1. pol. ${half(true)}`,
    `2. pol. ${half(false)}`,
    "",
    origin,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

function ShareCard({ view }: { readonly view: FinishedView }) {
  const [copied, setCopied] = useState(false);
  // Read after mount so server and client render the same text.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const text = buildShareText(view, origin).trimEnd();

  const card = useShareImage(view.day);

  const onShare = async () => {
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // User cancelled the share sheet.
    }
  };

  const onShareImage = async () => {
    if (!card.file || !card.url) return;
    try {
      if (navigator.canShare?.({ files: [card.file] })) {
        await navigator.share({ files: [card.file], text: origin });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    // Desktop browsers mostly can't share files: save the image instead.
    const link = document.createElement("a");
    link.href = card.url;
    link.download = card.file.name;
    link.click();
  };

  return (
    <section className="share" aria-label="Podijeli rezultat">
      <div className="share__body">
        {card.url ? (
          <img className="share__image" src={card.url} alt="Kartica s rezultatom i tokom utakmice" width={1080} height={1350} />
        ) : (
          <div className="share__image share__image--loading" aria-hidden="true" />
        )}
        <pre className="share__preview">{text}</pre>
      </div>
      <div className="share__actions">
        <button type="button" className="button" disabled={!card.file} onClick={() => void onShareImage()}>
          {card.failed ? "Slika nije dostupna" : card.file ? "Podijeli sliku" : "Pripremam sliku…"}
        </button>
        <button type="button" className="button button--quiet" onClick={() => void onShare()}>
          {copied ? "Kopirano" : "Podijeli tekst"}
        </button>
      </div>
    </section>
  );
}

/**
 * Fetches the result image up front: iOS Safari rejects navigator.share when a network request
 * sits between the tap and the call, so the file has to be ready before the button is pressed.
 */
function useShareImage(day: string) {
  const [state, setState] = useState<{ file: File | null; url: string | null; failed: boolean }>({
    file: null,
    url: null,
    failed: false,
  });

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    fetch("/igra/kartica", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`share card ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ file: new File([blob], `do-gola-${day}.png`, { type: "image/png" }), url, failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ file: null, url: null, failed: true });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [day]);

  return state;
}

function CrowdPanel({ categories }: { readonly categories: readonly CategoryInsight[] }) {
  return (
    <section className="panel" aria-labelledby="crowd-title">
      <h2 id="crowd-title" className="section-title">
        Glas tribina
      </h2>
      <p className="muted small">Što su danas odgovarali ostali. Postotak od svih točnih odgovora.</p>
      <ul className="crowd">
        {categories.map((category) => {
          const top = category.answers.filter((a) => a.players > 0).slice(0, CROWD_TOP);
          const lone =
            category.totalCorrect >= LONE_ANSWER_MIN_CORRECT
              ? category.answers.filter((a) => a.players === 1).slice(0, CROWD_TOP)
              : [];
          return (
            <li key={category.slot}>
              <span className="crowd__prompt">{category.prompt}</span>
              {top.length > 0 ? (
                <span className="crowd__top">
                  {top.map((a) => (
                    <span key={a.label} className="crowd__item">
                      <strong>{a.label}</strong> <span className="muted">{formatPercent(a.percent)}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="muted small">Još nitko nije pogodio.</span>
              )}
              {lone.length > 0 ? (
                <span className="muted small">Sjetio se samo jedan: {lone.map((a) => a.label).join(", ")}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function GlanceFooter({ glance }: { readonly glance: PlayerGlance }) {
  return (
    <footer className="glance">
      <MonthSummary month={glance.month} streak={glance.streak} />
      <LeaguesGlance leagues={glance.leagues} />
    </footer>
  );
}

function DemoOutro() {
  return (
    <section className="panel demo-outro" aria-label="Demo utakmica">
      <p style={{ margin: 0 }}>
        Ovo je bila <strong>demo utakmica</strong> na pitanjima jednog prošlog dana. Ne ulazi u bodove, niz, lige ni
        statistiku, a postoci su od igrača koji su taj dan igrali uživo.
      </p>
      <div className="demo-outro__actions">
        {/* A full load shows the demo intro again, so the timer only starts on "Počni". */}
        <a href="/demo" className="button button--quiet">
          Igraj ponovno
        </a>
        <Link href="/" className="button">
          Igraj današnju utakmicu
        </Link>
      </div>
    </section>
  );
}
