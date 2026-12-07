"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import type { TeamCategory } from "@/lib/league/insights";

export function InviteButton({ code, leagueName }: { readonly code: string; readonly leagueName: string }) {
  const [copied, setCopied] = useState(false);

  const onInvite = async () => {
    const url = `${window.location.origin}/lige/pozivnica/${code}`;
    const text = `Uđi u moju ligu „${leagueName}” u Do gola?`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setCopied(true);
      }
    } catch {
      // User cancelled the share sheet.
    }
  };

  return (
    <button type="button" className="button button--inline" onClick={() => void onInvite()}>
      {copied ? "Link kopiran" : "Pozovi ekipu"}
    </button>
  );
}

function answerText(answer: TeamCategory["answers"][number]): { readonly text: string; readonly wrong: boolean } {
  if (answer.label) return { text: answer.label, wrong: false };
  if (answer.rawAnswer) return { text: answer.rawAnswer, wrong: true };
  return { text: "isteklo vrijeme", wrong: true };
}

function resultText(answer: TeamCategory["answers"][number]): string {
  switch (answer.outcome) {
    case "goal":
      return "gol";
    case "gain":
      return `${answer.meters} m`;
    case "counter_stopped":
      return "obrana";
    case "miss":
      return "promašaj";
    case "conceded":
      return "primljen";
  }
}

export function TeamAnswers({
  categories,
  myId,
  avatars,
}: {
  readonly categories: readonly TeamCategory[];
  readonly myId: string;
  readonly avatars: Readonly<Record<string, string>>;
}) {
  const [index, setIndex] = useState(0);
  const category = categories[index];
  if (!category) return <p className="muted small">Još nema odgovora.</p>;

  const go = (delta: number) => setIndex((i) => (i + delta + categories.length) % categories.length);

  return (
    <div className="team">
      <div className="team__nav">
        <button type="button" className="team__arrow" onClick={() => go(-1)} aria-label="Prethodna kategorija">
          ‹
        </button>
        <div className="team__head" aria-live="polite">
          <span className="team__prompt">{category.prompt}</span>
          <span className="team__count">
            {index + 1} / {categories.length}
          </span>
        </div>
        <button type="button" className="team__arrow" onClick={() => go(1)} aria-label="Sljedeća kategorija">
          ›
        </button>
      </div>
      <div className="team__dots" aria-hidden="true">
        {categories.map((c, i) => (
          <span key={c.slot} className={i === index ? "is-active" : undefined} />
        ))}
      </div>
      <ul className="team__list">
        {category.answers.map((answer) => {
          const { text, wrong } = answerText(answer);
          return (
            <li key={answer.playerId} className={answer.playerId === myId ? "is-me" : undefined}>
              <Avatar id={answer.playerId} name={answer.name} src={avatars[answer.playerId]} size="sm" />
              <span className="team__who">
                <span className="team__name">{answer.playerId === myId ? "Ti" : answer.name}</span>
                <span className={wrong ? "team__answer team__answer--wrong" : "team__answer"}>{text}</span>
              </span>
              <span className={`team__result${wrong ? " team__result--bad" : ""}`}>{resultText(answer)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
