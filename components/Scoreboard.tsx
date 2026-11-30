interface Props {
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly meta?: string;
  readonly opponent?: string;
}

export function Scoreboard({ goalsFor, goalsAgainst, meta, opponent = "Protivnik" }: Props) {
  return (
    <div className="scoreboard" role="group" aria-label={`Rezultat ${goalsFor} naprama ${goalsAgainst}`}>
      <span className="scoreboard__side">Ti</span>
      <span className="scoreboard__score">
        {goalsFor}:{goalsAgainst}
      </span>
      <span className="scoreboard__side scoreboard__side--right">{opponent}</span>
      {meta ? <span className="scoreboard__meta">{meta}</span> : null}
    </div>
  );
}
