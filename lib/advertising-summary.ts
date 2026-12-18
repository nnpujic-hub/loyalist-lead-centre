import { addDays, inScopeDay, mondayOf } from "@/lib/advertising-dates";
import { allocateEntry } from "@/lib/advertising-schedule";
import {
  AD_PLATFORMS,
  SCOPE_START,
  type AdPlatform,
  type AdStatus,
  type AdvertisingEntry,
} from "@/lib/advertising-types";
import { formatDate } from "@/lib/format";

export type PlatformSplit = {
  spentActiveCents: number;
  plannedCents: number;
};

export type SummaryPeriod = {
  key: string;
  label: string;
  platforms: Record<AdPlatform, PlatformSplit>;
  spentActiveCents: number;
  plannedCents: number;
  totalCents: number;
};

export type AdvertisingSummary = {
  granularity: "month" | "week";
  periods: SummaryPeriod[];
  unscheduled: SummaryPeriod | null;
  totals: SummaryPeriod;
};

export type AdvertisingKpis = {
  spentActiveCents: number;
  plannedCents: number;
  totalCents: number;
  activeCount: number;
  activeByPlatform: Record<AdPlatform, number>;
  inScopeCount: number;
};

/**
 * Default book: the flight was still running on or after Nov 1, 2026,
 * it starts then or later, or it is an undated Active / Planned / Paused row
 * (the Dec 2026 Google Search relaunch). Completed history with no dates,
 * and anything that ended before Nov 1, stays in the archive.
 */
export function inNovember2026Scope(entry: AdvertisingEntry): boolean {
  if (entry.endDate && entry.endDate < SCOPE_START) return false;
  if (!entry.endDate && entry.startDate && entry.startDate < SCOPE_START) {
    return entry.status === "Active" || entry.status === "Planned";
  }
  if (!entry.startDate && !entry.endDate && entry.status === "Completed") return false;
  return true;
}

function emptySplit(): PlatformSplit {
  return { spentActiveCents: 0, plannedCents: 0 };
}

function emptyPlatforms(): Record<AdPlatform, PlatformSplit> {
  return {
    Meta: emptySplit(),
    "Google Ads": emptySplit(),
    Print: emptySplit(),
    Partner: emptySplit(),
  };
}

function bucket(status: AdStatus): keyof PlatformSplit {
  return status === "Planned" ? "plannedCents" : "spentActiveCents";
}

function finishPeriod(key: string, label: string, platforms: Record<AdPlatform, PlatformSplit>): SummaryPeriod {
  let spentActiveCents = 0;
  let plannedCents = 0;
  for (const platform of AD_PLATFORMS) {
    spentActiveCents += platforms[platform].spentActiveCents;
    plannedCents += platforms[platform].plannedCents;
  }
  return {
    key,
    label,
    platforms,
    spentActiveCents,
    plannedCents,
    totalCents: spentActiveCents + plannedCents,
  };
}

function nextMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  if (month === 12) return `${year + 1}-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

function periodKeys(granularity: "month" | "week", present: string[]): string[] {
  if (granularity === "month") {
    let end = "2027-12";
    for (const key of present) if (key > end) end = key;
    const keys: string[] = [];
    for (let cursor = "2026-11"; cursor <= end; cursor = nextMonthKey(cursor)) keys.push(cursor);
    return keys;
  }
  if (present.length === 0) return [];
  const sorted = present.slice().sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return [];
  const keys: string[] = [];
  for (let cursor = first; cursor <= last; cursor = addDays(cursor, 7)) keys.push(cursor);
  return keys;
}

export function summarizeAdvertising(entries: readonly AdvertisingEntry[], granularity: "month" | "week"): AdvertisingSummary {
  const cells = new Map<string, Record<AdPlatform, PlatformSplit>>();
  const unscheduledPlatforms = emptyPlatforms();
  let unscheduledCents = 0;

  for (const entry of entries) {
    if (!inNovember2026Scope(entry)) continue;
    const allocation = allocateEntry(entry);
    const field = bucket(entry.status);
    if (allocation.unscheduledCents !== 0) {
      unscheduledPlatforms[entry.platform][field] += allocation.unscheduledCents;
      unscheduledCents += allocation.unscheduledCents;
    }
    for (const [day, cents] of allocation.days) {
      if (!inScopeDay(day)) continue;
      const key = granularity === "month" ? day.slice(0, 7) : mondayOf(day);
      let row = cells.get(key);
      if (!row) {
        row = emptyPlatforms();
        cells.set(key, row);
      }
      row[entry.platform][field] += cents;
    }
  }

  const periods = periodKeys(granularity, [...cells.keys()]).map((key) =>
    finishPeriod(
      key,
      granularity === "month" ? monthLabel(key) : `Week of ${formatDate(key)}`,
      cells.get(key) ?? emptyPlatforms(),
    ),
  );

  const unscheduled =
    unscheduledCents === 0 ? null : finishPeriod("unscheduled", "Unscheduled", unscheduledPlatforms);

  const totalPlatforms = emptyPlatforms();
  for (const period of unscheduled ? [...periods, unscheduled] : periods) {
    for (const platform of AD_PLATFORMS) {
      totalPlatforms[platform].spentActiveCents += period.platforms[platform].spentActiveCents;
      totalPlatforms[platform].plannedCents += period.platforms[platform].plannedCents;
    }
  }

  return {
    granularity,
    periods,
    unscheduled,
    totals: finishPeriod("total", "Total", totalPlatforms),
  };
}

export function advertisingKpis(entries: readonly AdvertisingEntry[]): AdvertisingKpis {
  const summary = summarizeAdvertising(entries, "month");
  const scoped = entries.filter(inNovember2026Scope);
  const activeByPlatform: Record<AdPlatform, number> = {
    Meta: 0,
    "Google Ads": 0,
    Print: 0,
    Partner: 0,
  };
  const active = scoped.filter((entry) => entry.status === "Active");
  for (const entry of active) activeByPlatform[entry.platform] += 1;
  return {
    spentActiveCents: summary.totals.spentActiveCents,
    plannedCents: summary.totals.plannedCents,
    totalCents: summary.totals.totalCents,
    activeCount: active.length,
    activeByPlatform,
    inScopeCount: scoped.length,
  };
}

/** Nov 2026+ cents counted for this entry. Null cost stays null (unknown, not zero). */
export function scopedCostCents(entry: AdvertisingEntry): number | null {
  if (entry.costCad == null) return null;
  if (!inNovember2026Scope(entry)) return 0;
  const allocation = allocateEntry(entry);
  let total = allocation.unscheduledCents;
  for (const [day, cents] of allocation.days) {
    if (inScopeDay(day)) total += cents;
  }
  return total;
}
