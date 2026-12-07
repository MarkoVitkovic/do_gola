import Link from "next/link";
import { formatDay } from "@/lib/day";

/** Previous/next links between past days. */
export function DayNav({
  base,
  previousDay,
  nextDay,
}: {
  readonly base: string;
  readonly previousDay: string | null;
  readonly nextDay: string | null;
}) {
  return (
    <nav className="day-nav" aria-label="Drugi dani">
      {previousDay ? <Link href={`${base}/${previousDay}`}>← {formatDay(previousDay)}</Link> : <span />}
      {nextDay ? <Link href={`${base}/${nextDay}`}>{formatDay(nextDay)} →</Link> : <span />}
    </nav>
  );
}
