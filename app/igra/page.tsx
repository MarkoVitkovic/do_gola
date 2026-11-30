import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadGame } from "@/lib/game/service";
import { Game } from "./Game";

export const metadata: Metadata = { title: "Današnja utakmica – Do gola?" };

export default async function GamePage() {
  const user = await requireUser();
  const view = await loadGame(user.id);
  // Keyed by day so a tab left open over midnight remounts with fresh state.
  return <Game key={view.day} initialView={view} />;
}
