/** Calendar dates as YYYY-MM-DD. Forecasts use these, not monthly equivalents. */

export type CivilDate = { y: number; m: number; d: number };

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function parseCivilDate(value: string | null | undefined): CivilDate | null {
  if (!value) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) {
    return null;
  }
  return { y, m, d };
}

export function civilKey(date: CivilDate): string {
  return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

export function addCivilDays(date: CivilDate, days: number): CivilDate {
  const utc = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: utc.getUTCFullYear(), m: utc.getUTCMonth() + 1, d: utc.getUTCDate() };
}

/** Month arithmetic from the original day, clamped to the target month (31 Jan → 28/29 Feb). */
export function addCivilMonths(date: CivilDate, months: number): CivilDate {
  const index = date.y * 12 + (date.m - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  const d = Math.min(date.d, daysInMonth(y, m));
  return { y, m, d };
}

export function compareCivil(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

export function weekdayUtc(date: CivilDate): number {
  return new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay();
}

export function civilFromInstant(instant: Date, timeZone: string): string | null {
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(instant);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    return null;
  }
  const key = `${year}-${month}-${day}`;
  return parseCivilDate(key) ? key : null;
}

/**
 * Date-only strings stay as written.
 * Instants are converted in `timeZone` so a late UTC evening is not the wrong local day.
 */
export function toCivilDate(value: string | null | undefined, timeZone = "Europe/London"): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return parseCivilDate(trimmed) ? trimmed : null;
  }
  return civilFromInstant(new Date(trimmed), timeZone);
}

export function displayToCivil(value: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const key = `${match[3]}-${match[2]}-${match[1]}`;
  return parseCivilDate(key) ? key : null;
}

export function civilToDisplay(value: string): string {
  const parsed = parseCivilDate(value);
  if (!parsed) {
    return value;
  }
  return `${String(parsed.d).padStart(2, "0")}-${String(parsed.m).padStart(2, "0")}-${parsed.y}`;
}
