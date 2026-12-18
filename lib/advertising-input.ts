import { LeadError } from "@/lib/errors";
import { isIsoDate } from "@/lib/advertising-dates";
import { toCents } from "@/lib/advertising-money";
import { isAdPlatform, isAdStatus, type AdPlatform, type AdStatus } from "@/lib/advertising-types";

const LIMITS = {
  name: 200,
  channelDetail: 10_000,
  dateLabel: 300,
  costNotes: 10_000,
  source: 10_000,
  notes: 10_000,
} as const;

export type AdvertisingWrite = {
  name: string;
  platform: AdPlatform;
  channelDetail: string;
  status: AdStatus;
  startDate: string | null;
  endDate: string | null;
  dateLabel: string;
  costCad: number | null;
  costNotes: string;
  source: string;
  notes: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(body: Record<string, unknown>, key: string, label: string, max: number, required = false): string {
  const value = body[key];
  if (value == null || value === "") {
    if (required) throw new LeadError(`${label} is required.`);
    return "";
  }
  if (typeof value !== "string") throw new LeadError(`${label} needs to be text.`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new LeadError(`${label} is required.`);
    return "";
  }
  if (trimmed.length > max) throw new LeadError(`${label} needs to be ${max} characters or fewer.`);
  return trimmed;
}

function dateField(body: Record<string, unknown>, key: string, label: string): string | null {
  const value = body[key];
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !isIsoDate(value)) throw new LeadError(`${label} needs to be a real date.`);
  return value;
}

function moneyField(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(number) || number < 0) {
    throw new LeadError("Cost needs to be a CAD amount, or blank when it is not known yet.");
  }
  if (number > 10_000_000) throw new LeadError("Cost looks too large.");
  const cents = toCents(number);
  if (Math.abs(number - cents / 100) > 0.001) throw new LeadError("Cost can use at most two decimal places.");
  return cents / 100;
}

export function parseAdvertisingWrite(body: unknown): AdvertisingWrite {
  if (!isRecord(body)) throw new LeadError("The advertising entry could not be read.");
  const name = text(body, "name", "Ad name", LIMITS.name, true);
  const platform = text(body, "platform", "Platform", 40, true);
  if (!isAdPlatform(platform)) throw new LeadError("Platform needs to be Meta, Google Ads, Print, or Partner.");
  const status = text(body, "status", "Status", 40, true);
  if (!isAdStatus(status)) throw new LeadError("Status needs to be Active, Planned, Completed, or Paused.");
  const startDate = dateField(body, "startDate", "Start date");
  const endDate = dateField(body, "endDate", "End date");
  if (startDate && endDate && endDate < startDate) throw new LeadError("End date needs to be on or after the start date.");
  return {
    name,
    platform,
    channelDetail: text(body, "channelDetail", "Channel detail", LIMITS.channelDetail),
    status,
    startDate,
    endDate,
    dateLabel: text(body, "dateLabel", "Date label", LIMITS.dateLabel),
    costCad: moneyField(body.costCad),
    costNotes: text(body, "costNotes", "Cost notes", LIMITS.costNotes),
    source: text(body, "source", "Source", LIMITS.source),
    notes: text(body, "notes", "Notes", LIMITS.notes),
  };
}

export function entryToWrite(entry: {
  name: string;
  platform: AdPlatform;
  channelDetail: string;
  status: AdStatus;
  startDate: string | null;
  endDate: string | null;
  dateLabel: string;
  costCad: number | null;
  costNotes: string;
  source: string;
  notes: string;
}): AdvertisingWrite {
  return {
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
  };
}
