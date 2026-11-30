const GAME_TIME_ZONE = "Europe/Zagreb";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: GAME_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Game day as YYYY-MM-DD. A new set starts at midnight Croatian time for everyone. */
export function gameDay(now: Date = new Date()): string {
  return dayFormatter.format(now);
}

export function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  return `${Number(date)}. ${Number(month)}. ${year}.`;
}

export function isIsoDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
