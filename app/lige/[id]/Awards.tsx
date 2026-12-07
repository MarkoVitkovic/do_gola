import type { Awards } from "@/lib/league/insights";

export function AwardsList({ awards, myName }: { readonly awards: Awards; readonly myName: string | undefined }) {
  const who = (name: string) => (name === myName ? "Ti" : name);
  const percent = (share: number) => (share < 0.01 ? "<1 %" : `${Math.round(share * 100)} %`);
  const empty = !awards.masterstroke && awards.sameMind.length === 0 && !awards.fastest && !awards.woodenLeg;

  if (empty) return <p className="muted small">Još nema nagrada. Pričekaj da odigra još netko.</p>;

  return (
    <ul className="awards">
      {awards.masterstroke ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            🎯
          </span>
          <span>
            <span className="awards__title">Majstorski potez</span>
            <strong>{who(awards.masterstroke.name)}</strong>: „{awards.masterstroke.label}”{" "}
            <span className="muted small">
              · {awards.masterstroke.prompt} · {percent(awards.masterstroke.share)} · {awards.masterstroke.meters} m
            </span>
          </span>
        </li>
      ) : null}
      {awards.sameMind.map((group) => (
        <li key={`${group.prompt}-${group.label}`}>
          <span className="awards__icon" aria-hidden="true">
            🤝
          </span>
          <span>
            <span className="awards__title">Ista misao</span>
            <strong>{group.names.map(who).join(" i ")}</strong>: „{group.label}”{" "}
            <span className="muted small">· {group.prompt}</span>
          </span>
        </li>
      ))}
      {awards.fastest ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            ⚡
          </span>
          <span>
            <span className="awards__title">Najbrži prst</span>
            <strong>{who(awards.fastest.name)}</strong>: „{awards.fastest.label}” za{" "}
            {awards.fastest.seconds.toLocaleString("hr-HR")} s <span className="muted small">· {awards.fastest.prompt}</span>
          </span>
        </li>
      ) : null}
      {awards.woodenLeg ? (
        <li>
          <span className="awards__icon" aria-hidden="true">
            🪵
          </span>
          <span>
            <span className="awards__title">Drvena noga</span>
            <strong>{awards.woodenLeg.names.map(who).join(", ")}</strong>{" "}
            <span className="muted small">
              · {awards.woodenLeg.misses} {awards.woodenLeg.misses === 1 ? "promašaj" : "promašaja"}
            </span>
          </span>
        </li>
      ) : null}
    </ul>
  );
}
