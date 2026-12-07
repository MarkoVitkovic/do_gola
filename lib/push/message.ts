export interface PushPayload {
  readonly title: string;
  readonly body: string;
  /** Opened when the notification is tapped. */
  readonly url: string;
  /** Same tag replaces an older notification instead of stacking. */
  readonly tag: string;
}

export interface ReminderContext {
  /** Days in a row finished up to yesterday; today's match would extend it. */
  readonly streak: number;
  readonly inLeague: boolean;
}

function days(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  return last === 1 && lastTwo !== 11 ? "dan" : "dana";
}

/** The evening reminder for someone who hasn't finished today's match. */
export function reminderMessage({ streak, inLeague }: ReminderContext): PushPayload {
  const body =
    streak > 0
      ? `Niz od ${streak} ${days(streak)} puca u ponoć. Imaš 8 kategorija i 25 sekundi za svaku.`
      : inLeague
        ? "Današnje kolo lige se igra do ponoći, a suparnik te čeka."
        : "Današnja utakmica traje do ponoći. 8 kategorija, 25 sekundi za svaku.";
  return {
    title: streak > 0 ? "🔥 Danas još nisi igrao" : "⚽ Danas još nisi igrao",
    body: streak > 0 && inLeague ? `${body} U ligi te čeka i današnje kolo.` : body,
    url: "/",
    tag: "daily-reminder",
  };
}

export const TEST_MESSAGE: PushPayload = {
  title: "Do gola? ⚽",
  body: "Obavijesti rade. Podsjetnik stiže navečer ako taj dan još nisi odigrao.",
  url: "/profil",
  tag: "test",
};
