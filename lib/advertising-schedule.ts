import { addDays, eachDay, isIsoDate, monthStart, nextMonthStart } from "@/lib/advertising-dates";
import { addCents, spreadCents, sumCents, toCents } from "@/lib/advertising-money";
import type { AdvertisingEntry } from "@/lib/advertising-types";

export type Allocation = {
  /** Cents charged to a calendar day. */
  days: ReadonlyMap<string, number>;
  /**
   * Cents that belong in the Nov 2026+ totals but have no confirmed month.
   * The Farmers Forum website banner is the verified case: six months in 2027, dates TBD.
   */
  unscheduledCents: number;
};

type Lock = {
  costCad: number;
  startDate: string;
  endDate: string;
  build: () => Allocation;
};

const PEAK_MONTHS = [4, 5, 6, 10, 11, 12] as const;

function daysOfMonth(year: number, month: number): string[] {
  return eachDay(monthStart(year, month), nextMonthStart(year, month));
}

function fillMonth(target: Map<string, number>, year: number, month: number, cents: number): void {
  addCents(target, spreadCents(cents, daysOfMonth(year, month)));
}

function peakMonths(centsPerMonth: number): Allocation {
  const days = new Map<string, number>();
  for (const month of PEAK_MONTHS) fillMonth(days, 2027, month, centsPerMonth);
  return { days, unscheduledCents: 0 };
}

function eachMonthOf2027(centsPerMonth: number): Allocation {
  const days = new Map<string, number>();
  for (let month = 1; month <= 12; month += 1) fillMonth(days, 2027, month, centsPerMonth);
  return { days, unscheduledCents: 0 };
}

/**
 * Schedules below are the verified flight calendars. Dollar amounts are the
 * seed costs split the way the source notes already describe. They are not new prices.
 * A saved edit to the amount or the dates leaves this path and uses an even daily spread.
 */
const LOCKS: Record<string, Lock> = {
  "meta-2027-option-b-plan": {
    costCad: 6000,
    startDate: "2027-04-01",
    endDate: "2027-12-31",
    build: () => peakMonths(toCents(1000)),
  },
  "gads-2027-option-b-plan": {
    costCad: 5400,
    startDate: "2027-04-01",
    endDate: "2027-12-31",
    build: () => peakMonths(toCents(900)),
  },
  "print-better-farming-ontario-2027": {
    costCad: 6965,
    startDate: "2027-02-01",
    endDate: "2027-09-30",
    build: () => {
      const days = new Map<string, number>();
      fillMonth(days, 2027, 2, toCents(3465));
      fillMonth(days, 2027, 4, toCents(875));
      fillMonth(days, 2027, 5, toCents(875));
      fillMonth(days, 2027, 9, toCents(1750));
      return { days, unscheduledCents: 0 };
    },
  },
  "print-ovfs-program-2027": {
    costCad: 910,
    startDate: "2027-02-17",
    endDate: "2027-03-11",
    build: () => ({ days: new Map([["2027-02-17", toCents(910)]]), unscheduledCents: 0 }),
  },
  "partner-farms-com-web-banners-2027": {
    costCad: 5600,
    startDate: "2027-03-01",
    endDate: "2027-11-30",
    build: () => {
      const days = new Map<string, number>();
      fillMonth(days, 2027, 3, toCents(1400));
      addCents(days, spreadCents(toCents(1400), [...daysOfMonth(2027, 4), ...daysOfMonth(2027, 5)]));
      fillMonth(days, 2027, 9, toCents(1400));
      addCents(days, spreadCents(toCents(1400), [...daysOfMonth(2027, 10), ...daysOfMonth(2027, 11)]));
      return { days, unscheduledCents: 0 };
    },
  },
  "partner-farms-com-newsletter-2027": {
    costCad: 4000,
    startDate: "2027-03-07",
    endDate: "2027-11-30",
    build: () => {
      const days = new Map<string, number>();
      let cursor = "2027-03-07";
      for (let week = 0; week < 8; week += 1) {
        days.set(cursor, toCents(500));
        cursor = addDays(cursor, 7);
      }
      return { days, unscheduledCents: 0 };
    },
  },
  "print-farmers-forum-eastern-2027": {
    costCad: 3865.8,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    build: () => eachMonthOf2027(toCents(3865.8) / 12),
  },
  "print-milk-producer-dfo-2027": {
    costCad: 7944,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    build: () => eachMonthOf2027(toCents(7944) / 12),
  },
  "print-consumables-2027": {
    costCad: 1500,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    build: () => eachMonthOf2027(toCents(1500) / 12),
  },
  "partner-farmers-forum-web-banner-2027": {
    costCad: 3300,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    build: () => ({ days: new Map(), unscheduledCents: toCents(3300) }),
  },
  "partner-trade-shows-booth-2027": {
    costCad: 13000,
    startDate: "2027-01-01",
    endDate: "2027-09-30",
    build: () => {
      const days = new Map<string, number>();
      addCents(days, spreadCents(toCents(8000), eachDay("2027-01-01", "2027-04-01")));
      addCents(days, spreadCents(toCents(5000), eachDay("2027-07-01", "2027-10-01")));
      return { days, unscheduledCents: 0 };
    },
  },
};

function dailyRateCents(costNotes: string): number | null {
  const match = /\$(\d+(?:\.\d+)?)\/day/.exec(costNotes);
  if (!match) return null;
  return toCents(Number(match[1]));
}

function genericAllocation(entry: AdvertisingEntry, cents: number): Allocation {
  const { startDate, endDate } = entry;
  if (startDate && endDate && isIsoDate(startDate) && isIsoDate(endDate) && endDate > startDate) {
    const rate = dailyRateCents(entry.costNotes);
    const span = eachDay(startDate, endDate);
    if (rate != null && rate > 0 && span.length > 0 && rate * span.length === cents) {
      const days = new Map<string, number>();
      for (const day of span) days.set(day, rate);
      return { days, unscheduledCents: 0 };
    }
    const last = endDate >= startDate ? endDate : startDate;
    const first = endDate >= startDate ? startDate : endDate;
    return { days: spreadCents(cents, eachDay(first, addDays(last, 1))), unscheduledCents: 0 };
  }
  if (startDate && isIsoDate(startDate)) return { days: new Map([[startDate, cents]]), unscheduledCents: 0 };
  if (endDate && isIsoDate(endDate)) return { days: new Map([[endDate, cents]]), unscheduledCents: 0 };
  return { days: new Map(), unscheduledCents: cents };
}

function lockMatches(entry: AdvertisingEntry, lock: Lock): boolean {
  return (
    entry.costCad != null &&
    toCents(entry.costCad) === toCents(lock.costCad) &&
    entry.startDate === lock.startDate &&
    entry.endDate === lock.endDate
  );
}

export function allocateEntry(entry: AdvertisingEntry): Allocation {
  if (entry.costCad == null) return { days: new Map(), unscheduledCents: 0 };
  const cents = toCents(entry.costCad);
  if (cents === 0) return { days: new Map(), unscheduledCents: 0 };
  const seedKey = entry.seedId ?? entry.id;
  const lock = LOCKS[seedKey];
  if (lock && lockMatches(entry, lock)) return lock.build();
  return genericAllocation(entry, cents);
}

export function allocationTotalCents(allocation: Allocation): number {
  return sumCents(allocation.days) + allocation.unscheduledCents;
}

export const ALLOCATION_FOOTNOTES = [
  "Amounts are pre-tax CAD. The log shows each verified total. This summary counts only the share on or after Nov 1, 2026.",
  "RBS Eastern Ontario Leads — 30-Day is $30 a day from Dec 18, 2026 up to Jan 17, 2027 (30 days): $420 in December and $480 in January.",
  "Any other flight with a start and end date is spread evenly across every day from the start date through the end date. Leftover cents sit on the last days so the flight still sums to its verified total.",
  "Named 2027 plans are not smeared across gap months. Meta is $1,000 and Google Ads is $900 in each of Apr, May, Jun, Oct, Nov, and Dec 2027. Better Farming is $3,465 in February, $875 in April, $875 in May (the Apr/May issue split in half), and $1,750 in September. Farms.com banners are four $1,400 flights: March, April–May by day, September, and October–November by day. The e-newsletter is eight $500 weeks starting Mar 7, 2027. Farmers Forum print is $322.15 each month and Milk Producer is $662 each month. Consumables are $125 each month ($375 a quarter). Trade shows use the $13,000 low estimate: $8,000 across Q1 (fees plus the booth) and $5,000 across Q3. The OVFS program ad is placed on its Feb 17, 2027 distribution date.",
  "The Farmers Forum website banner is $3,300 for six months whose dates are still TBD, so it stays on the Unscheduled row instead of being assigned to months that are not booked.",
  "The Aug 24–Nov 16, 2026 Meta campaign contributes only Nov 1–16. Campaigns that ended before Nov 1, 2026 stay in the archive and out of these totals.",
  "Q4 2026 SouthEastern Ontario Leads and the paused Google Search relaunch have no verified cost, so they add $0 and are not double-counted against the 2027 Google Ads plan.",
  "Weeks start on Monday. A month or week cell is the sum of the daily amounts that fall inside it.",
  "An entry you add or edit keeps an even daily spread across its own dates. A named schedule stays in place only while that verified amount and those dates are unchanged.",
] as const;
