import { redirect } from "next/navigation";

/** The game lives on the home page; keep old links and bookmarks working. */
export default function GamePage() {
  redirect("/");
}
