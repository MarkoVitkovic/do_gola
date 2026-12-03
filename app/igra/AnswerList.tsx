"use client";

import { useId, useMemo, useState } from "react";
import { METER_TIERS } from "@/lib/game/engine";
import type { AnswerStat, CategoryInsight } from "@/lib/game/insights";
import { normalizeAnswer } from "@/lib/game/matching";
import { plural } from "@/lib/plural";
import { formatPercent, players } from "./format";

/** Long lists get a search box; short ones are easier to just scan. */
const SEARCH_FROM = 12;

type Order = "meters" | "popular";

const TIER_ICON: Readonly<Record<number, string>> = {
  [METER_TIERS[0]?.meters ?? 0]: "🚶",
  [METER_TIERS[1]?.meters ?? 0]: "🏃",
  [METER_TIERS[2]?.meters ?? 0]: "⚡",
  [METER_TIERS[3]?.meters ?? 0]: "🚀",
  [METER_TIERS[4]?.meters ?? 0]: "⚽",
};

function tierIcon(meters: number): string {
  return TIER_ICON[meters] ?? "•";
}

function tierLabel(meters: number): string {
  return METER_TIERS.find((t) => t.meters === meters)?.label ?? `${meters} m`;
}

export function AnswerList({ insight }: { readonly insight: CategoryInsight }) {
  const [tier, setTier] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("meters");
  const searchId = useId();

  const tiers = useMemo(() => {
    const counts = new Map<number, number>();
    for (const a of insight.answers) counts.set(a.meters, (counts.get(a.meters) ?? 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a - b);
  }, [insight.answers]);

  const best = tiers.at(-1);
  const mine = insight.answers.find((a) => a.mine);

  const shown = useMemo(() => {
    const needle = normalizeAnswer(query);
    const filtered = insight.answers.filter(
      (a) => (tier === null || a.meters === tier) && (!needle || normalizeAnswer(a.label).includes(needle)),
    );
    // insight.answers arrives most-popular first; reversed, the most valuable (rarest) answers lead.
    return order === "popular" ? filtered : [...filtered].reverse();
  }, [insight.answers, tier, query, order]);

  return (
    <div className="answers">
      <p className="muted small answers__note">
        {insight.totalCorrect === 0
          ? "Još nitko nije pogodio. Metri su procjena prije prvih odgovora."
          : `${players(insight.totalCorrect)} pogodilo. Metri su ono što odgovor vrijedi sada, bez bonusa za brzinu.`}
      </p>

      {best ? (
        <p className="answers__best">
          <span aria-hidden="true">{tierIcon(best[0])}</span> Najviše donosi: <strong>+{best[0]} m</strong> (
          {tierLabel(best[0])}, {plural(best[1], "odgovor", "odgovora", "odgovora")})
          {mine ? (
            <>
              {" "}
              · tvoj: <strong>+{mine.meters} m</strong>
            </>
          ) : null}
        </p>
      ) : null}

      <div className="answers__chips" role="group" aria-label="Filtriraj po metrima">
        <button
          type="button"
          className={`chip${tier === null ? " is-active" : ""}`}
          aria-pressed={tier === null}
          onClick={() => setTier(null)}
        >
          Svi <span className="chip__count">{insight.answers.length}</span>
        </button>
        {tiers.map(([meters, count]) => (
          <button
            key={meters}
            type="button"
            className={`chip${tier === meters ? " is-active" : ""}`}
            aria-pressed={tier === meters}
            title={`${tierLabel(meters)}: +${meters} m`}
            onClick={() => setTier(tier === meters ? null : meters)}
          >
            <span aria-hidden="true">{tierIcon(meters)}</span> +{meters} m <span className="chip__count">{count}</span>
          </button>
        ))}
      </div>

      <div className="answers__order" role="group" aria-label="Redoslijed">
        <span className="muted small">Poredaj:</span>
        <button
          type="button"
          className={`chip${order === "meters" ? " is-active" : ""}`}
          aria-pressed={order === "meters"}
          onClick={() => setOrder("meters")}
        >
          Najviše metara
        </button>
        <button
          type="button"
          className={`chip${order === "popular" ? " is-active" : ""}`}
          aria-pressed={order === "popular"}
          onClick={() => setOrder("popular")}
        >
          Najčešći
        </button>
      </div>

      {insight.answers.length >= SEARCH_FROM ? (
        <>
          <label htmlFor={searchId} className="sr-only">
            Traži odgovor
          </label>
          <input
            id={searchId}
            type="search"
            className="answers__search"
            placeholder={`Traži među ${plural(insight.answers.length, "odgovorom", "odgovora", "odgovora")}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </>
      ) : null}

      {shown.length === 0 ? (
        <p className="muted small">Nema takvog odgovora.</p>
      ) : (
        <ol className="answers__list">
          {shown.map((answer) => (
            <AnswerRow key={answer.label} answer={answer} best={answer.meters === best?.[0]} />
          ))}
        </ol>
      )}
    </div>
  );
}

function AnswerRow({ answer, best }: { readonly answer: AnswerStat; readonly best: boolean }) {
  const classes = [answer.mine ? "is-mine" : "", best ? "is-best" : ""].filter(Boolean).join(" ");
  return (
    <li className={classes || undefined}>
      <span className="answers__tier" title={tierLabel(answer.meters)} aria-hidden="true">
        {tierIcon(answer.meters)}
      </span>
      <span className="answers__label">
        {answer.label}
        {answer.mine ? <span className="badge">tvoj</span> : null}
      </span>
      <span className="answers__share">{answer.players > 0 ? formatPercent(answer.percent) : "–"}</span>
      <span className="answers__meters">+{answer.meters} m</span>
    </li>
  );
}
