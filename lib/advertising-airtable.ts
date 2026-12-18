import "server-only";

import { AdvertisingReadError, type AdvertisingAirtable } from "@/lib/advertising-client";
import { resolveAdvertisingTable } from "@/lib/advertising-guard";
import type { AdvertisingWrite } from "@/lib/advertising-input";
import { mapAdvertisingRecord, toAirtableFields } from "@/lib/advertising-record";
import type { StoredAdvertisingEntry } from "@/lib/advertising-types";
import { LeadError } from "@/lib/errors";
import { META_LEADS_TABLE_ID, SALES_LEADS_TABLE_ID } from "@/lib/marketing-guard";

/**
 * Advertising table only. This module never requests META Leads or the Leads table.
 */

type AirtableRecord = {
  id: string;
  fields?: Record<string, unknown>;
};

const RECORD_ID = /^rec[A-Za-z0-9]{14}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function baseId(): string {
  const id = process.env.AIRTABLE_BASE_ID?.trim();
  if (!id) throw new LeadError("AIRTABLE_BASE_ID is not set on the server.", 500);
  return id;
}

function tableName(): string {
  return resolveAdvertisingTable(process.env.AIRTABLE_ADVERTISING_TABLE_ID, process.env.LEADS_TABLE_ID);
}

function token(): string {
  const value = process.env.AIRTABLE_TOKEN;
  if (!value) {
    throw new LeadError("AIRTABLE_TOKEN is not set on the server. Set DEMO_MODE=true to use the verified log.", 500);
  }
  return value;
}

function collectionUrl(): string {
  return `https://api.airtable.com/v0/${baseId()}/${encodeURIComponent(tableName())}`;
}

function assertSafeUrl(url: string): void {
  if (url.includes(META_LEADS_TABLE_ID) || url.includes(SALES_LEADS_TABLE_ID)) {
    throw new LeadError("Blocked a request that targeted a sales lead table.", 500);
  }
  const leadsEnv = process.env.LEADS_TABLE_ID?.trim();
  if (leadsEnv && url.includes(leadsEnv)) {
    throw new LeadError("Blocked a request that targeted the Leads table.", 500);
  }
  if (!url.startsWith(collectionUrl())) {
    throw new LeadError("Advertising only reads and writes its own table.", 500);
  }
}

function airtableMessage(error: unknown): string {
  if (typeof error === "string") return error.slice(0, 240);
  if (isRecord(error) && typeof error.message === "string") return error.message.slice(0, 240);
  return "";
}

function isListingUrl(url: string): boolean {
  const collection = collectionUrl();
  return url === collection || url.startsWith(`${collection}?`);
}

async function airtableFetch<T>(url: string, init?: RequestInit): Promise<T> {
  assertSafeUrl(url);
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!response.ok) {
    const message = isRecord(body) ? airtableMessage(body.error) : "";
    const errorType = isRecord(body) && isRecord(body.error) && typeof body.error.type === "string" ? body.error.type : "";
    if (response.status === 404) {
      const writing = Boolean(init?.method && init.method !== "GET");
      const tableMissing = errorType === "TABLE_NOT_FOUND" || isListingUrl(url);
      if (writing && tableMissing) {
        throw new LeadError(
          "The Advertising table is not in Airtable yet. Add a table named Advertising (or set AIRTABLE_ADVERTISING_TABLE_ID). Nothing was saved, and Leads were not changed.",
          503,
        );
      }
      if (!writing) {
        throw new AdvertisingReadError(
          "No Advertising table in Airtable yet. Showing the verified log. Create the table to start saving new ads.",
        );
      }
      throw new LeadError("That ad is not on the Advertising table.", 404);
    }
    if (response.status === 401 || response.status === 403) {
      const refused = new AdvertisingReadError(
        "Airtable refused the token. Showing the verified log. Nothing was written to Leads.",
      );
      if (init?.method && init.method !== "GET") {
        throw new LeadError(
          "Airtable refused the token. Check that it can access the Lead Pipeline base. Nothing was saved.",
          502,
        );
      }
      throw refused;
    }
    if (response.status === 429) {
      throw new LeadError("Airtable is rate limiting requests. Wait a moment and try again.", 429);
    }
    if (errorType === "UNKNOWN_FIELD_NAME") {
      throw new LeadError(
        "The Advertising table is missing a field. Add Name, Platform, Channel Detail, Status, Start Date, End Date, Date Label, Cost CAD, Cost Notes, Source, Notes, Seed Id, and a Deleted checkbox.",
        502,
      );
    }
    throw new LeadError(message || "Airtable could not complete that advertising request.", 502);
  }
  return body as T;
}

async function listRecords(): Promise<StoredAdvertisingEntry[]> {
  const records: AirtableRecord[] = [];
  let offset = "";
  const seen = new Set<string>();
  do {
    if (offset) {
      if (seen.has(offset)) break;
      seen.add(offset);
    }
    const url = new URL(collectionUrl());
    url.searchParams.set("pageSize", "100");
    if (offset) url.searchParams.set("offset", offset);
    const page = await airtableFetch<{ records?: AirtableRecord[]; offset?: string }>(url.toString());
    records.push(...(page.records ?? []));
    offset = page.offset ?? "";
  } while (offset);
  return records.map((record) => mapAdvertisingRecord(record));
}

function assertAirtableId(id: string): void {
  if (!RECORD_ID.test(id)) throw new LeadError("That ad could not be found.", 404);
}

export function createAirtableAdvertising(): AdvertisingAirtable {
  return {
    list: listRecords,
    async create(input: AdvertisingWrite & { seedId: string | null; deleted: boolean }) {
      const record = await airtableFetch<AirtableRecord>(collectionUrl(), {
        method: "POST",
        body: JSON.stringify({ fields: toAirtableFields(input), typecast: true }),
      });
      return mapAdvertisingRecord(record);
    },
    async update(id: string, input: AdvertisingWrite & { seedId: string | null; deleted: boolean }) {
      assertAirtableId(id);
      const record = await airtableFetch<AirtableRecord>(`${collectionUrl()}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ fields: toAirtableFields(input), typecast: true }),
      });
      return mapAdvertisingRecord(record);
    },
    async remove(id: string) {
      assertAirtableId(id);
      await airtableFetch<{ id?: string }>(`${collectionUrl()}/${id}`, { method: "DELETE" });
    },
  };
}
