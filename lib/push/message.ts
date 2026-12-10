export interface PushPayload {
  readonly title: string;
  readonly body: string;
  /** Opened when the notification is tapped. */
  readonly url: string;
  /** Same tag replaces an older notification instead of stacking. */
  readonly tag: string;
  /** Light the app icon badge (installed app): set for league activity, cleared when it is read. */
  readonly badge?: boolean;
}

const PREVIEW_MAX = 120;

function preview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_MAX ? `${flat.slice(0, PREVIEW_MAX - 1).trimEnd()}…` : flat;
}

/** A new message in the league chat. Spoiler messages never show their text on the lock screen. */
export function chatMessagePush(m: {
  readonly leagueId: string;
  readonly leagueName: string;
  readonly author: string;
  readonly body: string;
  readonly spoiler: boolean;
}): PushPayload {
  return {
    title: `💬 ${m.leagueName}`,
    body: m.spoiler ? `${m.author} je poslao poruku sa spoilerom 🙈` : `${m.author}: ${preview(m.body)}`,
    url: `/lige/${m.leagueId}`,
    tag: `chat-${m.leagueId}`,
    badge: true,
  };
}

/** Someone reacted to a duel the player took part in. */
export function reactionPush(r: {
  readonly leagueId: string;
  readonly leagueName: string;
  readonly reactor: string;
  readonly emoji: string;
  readonly url: string;
  readonly fixtureId: string;
}): PushPayload {
  return {
    title: `${r.emoji} ${r.leagueName}`,
    body: `${r.reactor} je reagirao ${r.emoji} na tvoj dvoboj.`,
    url: r.url,
    tag: `reaction-${r.fixtureId}`,
    badge: true,
  };
}

export interface ReminderContext {
  /** Days in a row finished up to yesterday; today's match would extend it. */
  readonly streak: number;
  /** Missing today wouldn't end the streak (the shield is ready). */
  readonly streakProtected: boolean;
  /** Yesterday was missed and forgiven: missing today too ends the streak. */
  readonly shieldedYesterday?: boolean;
  readonly inLeague: boolean;
}

function days(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  return last === 1 && lastTwo !== 11 ? "dan" : "dana";
}

/** The evening reminder for someone who hasn't finished today's match. */
export function reminderMessage({ streak, streakProtected, shieldedYesterday, inLeague }: ReminderContext): PushPayload {
  if (streak > 0 && shieldedYesterday) {
    return {
      title: "🔥 Zadnja prilika za niz",
      body: `Jučer te spasila zaštita, ali danas nema druge: niz od ${streak} ${days(streak)} puca u ponoć.`,
      url: "/",
      tag: "daily-reminder",
    };
  }
  const body =
    streak > 0
      ? streakProtected
        ? `Niz od ${streak} ${days(streak)} danas čuva zaštita, ali bolje je ne trošiti je. 8 kategorija, 25 sekundi.`
        : `Niz od ${streak} ${days(streak)} puca u ponoć. Imaš 8 kategorija i 25 sekundi za svaku.`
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

/** Morning after a missed day: the shield saved the streak, but only today counts now. */
export function rescueMessage(streak: number): PushPayload {
  return {
    title: "🛡️ Niz je spašen, ali nije gotovo",
    body: `Jučer si propustio utakmicu, a zaštita je sačuvala niz od ${streak} ${days(streak)}. Danas ga ne smiješ propustiti.`,
    url: "/",
    tag: "streak-rescue",
  };
}

export const TEST_MESSAGE: PushPayload = {
  title: "Do gola? ⚽",
  body: "Obavijesti rade. Podsjetnik stiže navečer ako taj dan još nisi odigrao.",
  url: "/profil",
  tag: "test",
};
