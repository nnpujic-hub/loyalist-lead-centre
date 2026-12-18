import assert from "node:assert/strict";
import test from "node:test";

import { resolveAdvertisingTable } from "@/lib/advertising-guard";
import { parseAdvertisingWrite } from "@/lib/advertising-input";
import { toCents } from "@/lib/advertising-money";
import { allocateEntry, allocationTotalCents } from "@/lib/advertising-schedule";
import { verifiedAdvertisingEntries } from "@/lib/advertising-seed";
import {
  advertisingKpis,
  inNovember2026Scope,
  summarizeAdvertising,
} from "@/lib/advertising-summary";
import { META_LEADS_TABLE_ID, SALES_LEADS_TABLE_ID } from "@/lib/marketing-guard";

const seed = verifiedAdvertisingEntries();

function byId(id: string) {
  const entry = seed.find((item) => item.id === id);
  assert.ok(entry, id);
  return entry;
}

function monthCell(month: string, platform: "Meta" | "Google Ads" | "Print" | "Partner") {
  const summary = summarizeAdvertising(seed, "month");
  const period = summary.periods.find((item) => item.key === month);
  assert.ok(period, month);
  return period.platforms[platform];
}

test("November 2026+ is the default scope and pre-November history is archived", () => {
  const archived = seed.filter((entry) => !inNovember2026Scope(entry)).map((entry) => entry.id);
  assert.deepEqual(archived.sort(), [
    "gads-rbs-ontario-pmax-2025-2026",
    "gads-rbs-search-hist-2026",
    "meta-prior-campaign-2026",
  ]);
  assert.equal(seed.filter(inNovember2026Scope).length, 15);
  assert.equal(inNovember2026Scope(byId("meta-new-leads-campaign-2026")), true);
  assert.equal(inNovember2026Scope(byId("gads-rbs-search-relaunch-2027")), true);
  assert.equal(inNovember2026Scope(byId("meta-q4-2026-southeastern-ontario")), true);
});

test("every verified amount is allocated in full, including days before November 2026", () => {
  for (const entry of seed) {
    const allocation = allocateEntry(entry);
    const total = allocationTotalCents(allocation);
    if (entry.costCad == null) {
      assert.equal(total, 0, entry.id);
    } else {
      assert.equal(total, toCents(entry.costCad), entry.id);
    }
  }
});

test("the 30-day Meta flight is $30 a day and splits December and January", () => {
  assert.equal(monthCell("2026-12", "Meta").spentActiveCents, 14 * 3000);
  assert.equal(monthCell("2027-01", "Meta").spentActiveCents, 16 * 3000);
  const weeks = summarizeAdvertising(seed, "week");
  const week = (key: string) => weeks.periods.find((item) => item.key === key);
  assert.equal(week("2026-12-14")?.platforms.Meta.spentActiveCents, 3 * 3000);
  assert.equal(week("2026-12-21")?.platforms.Meta.spentActiveCents, 7 * 3000);
  assert.equal(week("2026-12-28")?.platforms.Meta.spentActiveCents, 7 * 3000);
  assert.equal(week("2027-01-04")?.platforms.Meta.spentActiveCents, 7 * 3000);
  assert.equal(week("2027-01-11")?.platforms.Meta.spentActiveCents, 6 * 3000);
  const flight = weeks.periods.reduce((sum, period) => sum + period.platforms.Meta.spentActiveCents, 0);
  assert.equal(flight, toCents(900) + 33888);
});

test("August–November Meta spend counts only November 1–16 in the default totals", () => {
  assert.equal(monthCell("2026-11", "Meta").spentActiveCents, 33888);
  assert.equal(summarizeAdvertising(seed, "month").periods.some((period) => period.key < "2026-11"), false);
  const kpis = advertisingKpis(seed);
  assert.equal(kpis.spentActiveCents, 33888 + toCents(900));
  assert.equal(kpis.plannedCents, toCents(58484.8));
  assert.equal(kpis.totalCents, kpis.spentActiveCents + kpis.plannedCents);
  assert.equal(kpis.activeCount, 1);
  assert.deepEqual(kpis.activeByPlatform, { Meta: 1, "Google Ads": 0, Print: 0, Partner: 0 });
});

test("2027 plans keep their named months and the monthly totals match the KPIs", () => {
  assert.equal(monthCell("2027-04", "Meta").plannedCents, toCents(1000));
  assert.equal(monthCell("2027-07", "Meta").plannedCents, 0);
  assert.equal(monthCell("2027-09", "Meta").plannedCents, 0);
  assert.equal(monthCell("2027-12", "Meta").plannedCents, toCents(1000));
  assert.equal(monthCell("2027-04", "Google Ads").plannedCents, toCents(900));
  assert.equal(monthCell("2027-01", "Google Ads").plannedCents, 0);
  assert.equal(monthCell("2027-02", "Print").plannedCents, toCents(3465) + toCents(910) + 32215 + 66200 + 12500);
  const summary = summarizeAdvertising(seed, "month");
  assert.equal(summary.unscheduled?.platforms.Partner.plannedCents, toCents(3300));
  assert.equal(summary.totals.totalCents, advertisingKpis(seed).totalCents);
  const weekly = summarizeAdvertising(seed, "week");
  assert.equal(weekly.totals.spentActiveCents, summary.totals.spentActiveCents);
  assert.equal(weekly.totals.plannedCents, summary.totals.plannedCents);
  const q1Trade = ["2027-01", "2027-02", "2027-03"].reduce(
    (sum, month) => sum + (monthCell(month, "Partner").plannedCents),
    0,
  );
  const q2Trade = ["2027-04", "2027-05", "2027-06"].reduce(
    (sum, month) => sum + monthCell(month, "Partner").plannedCents,
    0,
  );
  const q3Trade = ["2027-07", "2027-08", "2027-09"].reduce(
    (sum, month) => sum + monthCell(month, "Partner").plannedCents,
    0,
  );
  assert.ok(q1Trade > toCents(8000));
  assert.ok(q3Trade > toCents(5000));
  assert.ok(q2Trade < toCents(8000));
});

test("an edited verified flight leaves the named schedule and spreads across its new dates", () => {
  const original = byId("meta-2027-option-b-plan");
  const edited = { ...original, costCad: 1200, endDate: "2027-04-30" };
  const allocation = allocateEntry(edited);
  assert.equal(allocation.unscheduledCents, 0);
  assert.equal(allocationTotalCents(allocation), toCents(1200));
  assert.equal(allocation.days.has("2027-05-01"), false);
  assert.equal(allocation.days.has("2027-10-01"), false);
});

test("advertising table resolution never points at Leads or META Leads", () => {
  assert.equal(resolveAdvertisingTable(undefined), "Advertising");
  assert.equal(resolveAdvertisingTable("  "), "Advertising");
  assert.equal(resolveAdvertisingTable("tblAdvertTable001"), "tblAdvertTable001");
  assert.throws(() => resolveAdvertisingTable(SALES_LEADS_TABLE_ID), /Leads/);
  assert.throws(() => resolveAdvertisingTable(META_LEADS_TABLE_ID), /META Leads/);
  assert.throws(() => resolveAdvertisingTable("tblAXIk5T4wOIWLho"), /Marketing Relationships/);
  assert.throws(() => resolveAdvertisingTable("Leads"), /Leads/);
  assert.throws(() => resolveAdvertisingTable("tblCustomLeads01", "tblCustomLeads01"), /Leads/);
});

test("writes accept a verified entry and reject a bad platform or date", () => {
  const entry = byId("print-farmers-forum-eastern-2027");
  const parsed = parseAdvertisingWrite({
    name: entry.name,
    platform: entry.platform,
    channelDetail: entry.channelDetail,
    status: entry.status,
    startDate: entry.startDate,
    endDate: entry.endDate,
    dateLabel: entry.dateLabel,
    costCad: entry.costCad,
    costNotes: entry.costNotes,
    source: entry.source,
    notes: entry.notes,
  });
  assert.equal(parsed.costCad, 3865.8);
  assert.throws(() => parseAdvertisingWrite({ name: "Booth", platform: "TikTok", status: "Planned" }), /Platform/);
  assert.throws(() => parseAdvertisingWrite({ name: "Booth", platform: "Print", status: "Soon" }), /Status/);
  assert.throws(
    () => parseAdvertisingWrite({ name: "Booth", platform: "Print", status: "Planned", startDate: "2027-05-02", endDate: "2027-05-01" }),
    /End date/,
  );
  assert.equal(parseAdvertisingWrite({ name: "Unknown flight", platform: "Meta", status: "Active" }).costCad, null);
});
