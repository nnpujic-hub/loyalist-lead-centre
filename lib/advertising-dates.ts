import { SCOPE_START } from "@/lib/advertising-types";

const DAY_MS = 86_400_000;

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Whole days from start inclusive to end exclusive. */
export function diffDays(start: string, end: string): number {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);
  const span = Date.UTC(endYear, endMonth - 1, endDay) - Date.UTC(startYear, startMonth - 1, startDay);
  return Math.round(span / DAY_MS);
}

export function eachDay(startInclusive: string, endExclusive: string): string[] {
  const days: string[] = [];
  for (let cursor = startInclusive; cursor < endExclusive; cursor = addDays(cursor, 1)) {
    days.push(cursor);
  }
  return days;
}

export function monthStart(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function nextMonthStart(year: number, month: number): string {
  if (month === 12) return monthStart(year + 1, 1);
  return monthStart(year, month + 1);
}

/** Monday of the week that contains `iso`, as YYYY-MM-DD. Weeks start on Monday. */
export function mondayOf(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  return addDays(iso, delta);
}

export function inScopeDay(iso: string): boolean {
  return iso >= SCOPE_START;
}
