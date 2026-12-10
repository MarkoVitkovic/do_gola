"use client";

import { useState, useTransition } from "react";
import { REACTIONS, type Reaction, type ReactionCount } from "@/lib/league/chat-core";
import { toggleReactionAction } from "./chat-actions";

interface Props {
  readonly leagueId: string;
  readonly fixtureId: string;
  readonly initial: readonly ReactionCount[];
}

function toggled(counts: readonly ReactionCount[], emoji: Reaction): ReactionCount[] {
  const current = counts.find((c) => c.emoji === emoji);
  const next = current
    ? { ...current, count: current.count + (current.mine ? -1 : 1), mine: !current.mine }
    : { emoji, count: 1, mine: true, names: [] };
  const rest = counts.filter((c) => c.emoji !== emoji);
  return [...rest, next].filter((c) => c.count > 0).sort((a, b) => REACTIONS.indexOf(a.emoji) - REACTIONS.indexOf(b.emoji));
}

/** Emoji reactions on a duel; the tap shows at once and the server refresh follows. */
export function Reactions({ leagueId, fixtureId, initial }: Props) {
  const [counts, setCounts] = useState<readonly ReactionCount[]>(initial);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const toggle = (emoji: Reaction) => {
    const before = counts;
    setCounts(toggled(counts, emoji));
    setOpen(false);
    startTransition(async () => {
      const result = await toggleReactionAction(leagueId, fixtureId, emoji);
      if (!result.ok) setCounts(before);
    });
  };

  const unused = REACTIONS.filter((e) => !counts.some((c) => c.emoji === e));

  return (
    <div className="reactions" aria-busy={pending}>
      {counts.map((c) => (
        <button
          key={c.emoji}
          type="button"
          className={`reactions__chip${c.mine ? " is-mine" : ""}`}
          onClick={() => toggle(c.emoji)}
          title={c.names.length > 0 ? c.names.join(", ") : undefined}
          aria-pressed={c.mine}
          aria-label={`${c.emoji} ${c.count}`}
        >
          <span aria-hidden="true">{c.emoji}</span> {c.count}
        </button>
      ))}
      {unused.length > 0 ? (
        open ? (
          unused.map((emoji) => (
            <button key={emoji} type="button" className="reactions__chip reactions__chip--pick" onClick={() => toggle(emoji)} aria-label={`Reagiraj s ${emoji}`}>
              {emoji}
            </button>
          ))
        ) : (
          <button type="button" className="reactions__add" onClick={() => setOpen(true)} aria-label="Dodaj reakciju">
            +😀
          </button>
        )
      ) : null}
    </div>
  );
}
