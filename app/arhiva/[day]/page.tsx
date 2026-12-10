import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DayAnswers } from "@/components/DayAnswers";
import { DayLeaderboard } from "@/components/DayLeaderboard";
import { DayNav } from "@/components/DayNav";
import { getArchiveDay } from "@/lib/archive";
import { requireUser } from "@/lib/auth";
import { formatDay, isIsoDay } from "@/lib/day";
import { formatScore } from "@/lib/game/result";
import { loadDayLeaderboard } from "@/lib/leaderboard-service";

export const metadata: Metadata = { title: "Prethodni dan – Do gola?" };

interface Props {
  readonly params: Promise<{ day: string }>;
}

export default async function ArchiveDayPage({ params }: Props) {
  const user = await requireUser();
  const { day } = await params;
  if (!isIsoDay(day)) notFound();

  const [view, leaderboard] = await Promise.all([getArchiveDay(user.id, day), loadDayLeaderboard(day, user.id)]);
  if (!view) notFound();

  return (
    <div className="stack">
      <div>
        <p className="section-title">
          <Link href="/arhiva">Prethodni dani</Link>
        </p>
        <h1 style={{ margin: "0.2rem 0 0" }}>{formatDay(view.day)}</h1>
        <p className="muted small">
          {view.mine ? `Tvoj rezultat: ${formatScore(view.mine)}.` : "Taj dan nisi odigrao."} Postotak pokazuje koliko je
          igrača dalo koji odgovor, a metri koliko je odgovor vrijedio.
        </p>
      </div>

      <DayLeaderboard board={leaderboard} provisional={false} />

      <DayAnswers categories={view.categories} />

      <DayNav base="/arhiva" previousDay={view.previousDay} nextDay={view.nextDay} />
    </div>
  );
}
