/**
 * Reserve sets are parked on days in 1900 (see migration 0008). Real game days are always later,
 * so any query over a range of days must start after RESERVE_LAST_DAY.
 */
export const RESERVE_FIRST_DAY = "1900-01-01";
export const RESERVE_LAST_DAY = "1900-12-31";

export function isReserveDay(day: string): boolean {
  return day >= RESERVE_FIRST_DAY && day <= RESERVE_LAST_DAY;
}
