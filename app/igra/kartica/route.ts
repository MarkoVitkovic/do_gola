import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadGame, peekToday } from "@/lib/game/service";
import { shareCardModel, siteHost } from "@/lib/game/share-card";
import { renderShareCard } from "@/lib/game/share-card-image";
import { loadProfile } from "@/lib/profile";

/**
 * PNG of today's finished match for sharing. Only the signed-in player's own match, and only once
 * it is finished; peekToday first so this never starts a match.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if ((await peekToday(user.id)) !== "finished") return NextResponse.json({ error: "not_finished" }, { status: 404 });

  const [view, profile] = await Promise.all([loadGame(user.id), loadProfile(user.id)]);
  if (view.status !== "finished") return NextResponse.json({ error: "not_finished" }, { status: 404 });

  const model = shareCardModel({
    day: view.day,
    name: profile?.name ?? "Igrač",
    score: view.state,
    result: view.benchmark.result,
    benchmark: view.benchmark,
    betterThanPercent: view.insights.standing.betterThanPercent,
    moves: view.history,
    site: siteHost(process.env.NEXT_PUBLIC_SITE_URL ?? request.url),
  });

  return renderShareCard(model, {
    "Cache-Control": "private, no-store",
    "Content-Disposition": `inline; filename="do-gola-${view.day}.png"`,
  });
}
