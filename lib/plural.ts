/**
 * Croatian count agreement: 1, 21, 31… take `one`; 2–4, 22–24… take `few`; the rest (incl. 11–14) `many`.
 * plural(1, "bod", "boda", "bodova") === "1 bod"
 */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
  return `${count} ${word}`;
}
