/** Mid-tone backgrounds that all carry white initials at AA contrast. */
const COLORS = ["#c2410c", "#0f766e", "#7c3aed", "#b45309", "#1d4ed8", "#be185d", "#4d7c0f", "#0e7490"] as const;

function colorFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length] ?? COLORS[0];
}

function initials(name: string): string {
  const letters = [...name.trim()].filter((ch) => /\p{L}|\p{N}/u.test(ch));
  const first = letters[0] ?? "?";
  const second = letters[1] ?? "";
  return (first.toUpperCase() + second.toLowerCase()).slice(0, 2);
}

interface Props {
  readonly id: string | null;
  readonly name: string;
  /** Profile picture; falls back to coloured initials. */
  readonly src?: string | null;
  readonly size?: "sm" | "md" | "lg";
}

/** id null = "prosječni igrač dana". */
export function Avatar({ id, name, src, size = "md" }: Props) {
  if (id === null) {
    return (
      <span className={`avatar avatar--${size} avatar--bot`} aria-hidden="true">
        Ø
      </span>
    );
  }
  if (src) {
    return (
      // External provider image (e.g. Google); next/image would need every host whitelisted.
      // eslint-disable-next-line @next/next/no-img-element
      <img className={`avatar avatar--${size} avatar--img`} src={src} alt="" referrerPolicy="no-referrer" />
    );
  }
  return (
    <span className={`avatar avatar--${size}`} style={{ background: colorFor(id) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
