import type { AdvertisingWrite } from "@/lib/advertising-input";
import { isAdPlatform, isAdStatus, type StoredAdvertisingEntry } from "@/lib/advertising-types";
import { LeadError } from "@/lib/errors";

type AirtableRecord = {
  id: string;
  fields?: Record<string, unknown>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (isRecord(value) && typeof value.name === "string") return value.name;
  return "";
}

function asDate(value: unknown): string | null {
  const text = asString(value).trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return match?.[1] ?? null;
}

function asMoney(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : Number(asString(value));
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
}

export function mapAdvertisingRecord(record: AirtableRecord): StoredAdvertisingEntry {
  const fields = record.fields ?? {};
  const platform = asString(fields.Platform).trim();
  const status = asString(fields.Status).trim();
  if (!isAdPlatform(platform) || !isAdStatus(status)) {
    throw new LeadError(`Advertising row ${record.id} needs a platform and a status.`, 502);
  }
  const seedId = asString(fields["Seed Id"]).trim();
  return {
    id: record.id,
    seedId: seedId || null,
    name: asString(fields.Name).trim(),
    platform,
    channelDetail: asString(fields["Channel Detail"]),
    status,
    startDate: asDate(fields["Start Date"]),
    endDate: asDate(fields["End Date"]),
    dateLabel: asString(fields["Date Label"]),
    costCad: asMoney(fields["Cost CAD"]),
    costNotes: asString(fields["Cost Notes"]),
    source: asString(fields.Source),
    notes: asString(fields.Notes),
    persisted: true,
    deleted: fields.Deleted === true,
  };
}

export function toAirtableFields(input: AdvertisingWrite & { seedId: string | null; deleted: boolean }): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    Name: input.name,
    Platform: input.platform,
    "Channel Detail": input.channelDetail,
    Status: input.status,
    "Start Date": input.startDate,
    "End Date": input.endDate,
    "Date Label": input.dateLabel,
    "Cost CAD": input.costCad,
    "Cost Notes": input.costNotes,
    Source: input.source,
    Notes: input.notes,
  };
  if (input.seedId) fields["Seed Id"] = input.seedId;
  if (input.deleted) fields.Deleted = true;
  return fields;
}
