import type { ReactNode } from "react";

interface Props {
  readonly code: string;
  readonly title: string;
  readonly pitchLabel: string;
  /** "wide" for a page that isn't there, "counter" for a crash. */
  readonly tone: "wide" | "counter";
  readonly children: ReactNode;
}

/** Shared look of the 404 and error pages: the shot that missed. */
export function MissScene({ code, title, pitchLabel, tone, children }: Props) {
  return (
    <div className="stack miss">
      <div>
        <p className="section-title">{code}</p>
        <h1 style={{ marginTop: "0.25rem" }}>{title}</h1>
      </div>
      <div className={`pitch miss__pitch${tone === "counter" ? " pitch--defend" : ""}`} role="img" aria-label={pitchLabel}>
        <div className="pitch__center" />
        <div className="pitch__box" />
        <div className="pitch__goal" />
        <div className={`pitch__ball miss__ball miss__ball--${tone}`} />
        <span className="pitch__label">{pitchLabel}</span>
      </div>
      {children}
    </div>
  );
}
