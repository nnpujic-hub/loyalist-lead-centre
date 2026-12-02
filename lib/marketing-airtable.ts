import "server-only";

import { LeadError, assertMarketingRecordId } from "@/lib/errors";
import { resolveMarketingTableId, META_LEADS_TABLE_ID, SALES_LEADS_TABLE_ID } from "@/lib/marketing-guard";
import { mapMarketingRecord } from "@/lib/marketing-record";
import type { MarketingRelationship } from "@/lib/marketing-types";

/**
 * Marketing Relationships only. This module never imports the sales Airtable
 * client and never requests META Leads or the Leads table.
 */

type AirtableRecord = {
  id: string;
  createdTime?: string;
  fields?: Record<string, unknown>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function baseId(): string {
  const id = process.env.AIRTABLE_BASE_ID?.trim();
  if (!id) throw new LeadError("AIRTABLE_BASE_ID is not set on the server.", 500);
  return id;
}

function marketingTableId(): string {
  return resolveMarketingTableId(process.env.AIRTABLE_MARKETING_TABLE_ID, process.env.LEADS_TABLE_ID);
}

function token(): string {
  const value = process.env.AIRTABLE_TOKEN;
  if (!value) {
    throw new LeadError("AIRTABLE_TOKEN is not set on the server. Set DEMO_MODE=true to use sample data.", 500);
  }
  return value;
}

function collectionUrl(): string {
  return `https://api.airtable.com/v0/${baseId()}/${marketingTableId()}`;
}

function assertSafeUrl(url: string): void {
  if (url.includes(META_LEADS_TABLE_ID) || url.includes(SALES_LEADS_TABLE_ID)) {
    throw new LeadError("Blocked a request that targeted a sales lead table.", 500);
  }
  const leadsEnv = process.env.LEADS_TABLE_ID?.trim();
  if (leadsEnv && url.includes(leadsEnv)) {
    throw new LeadError("Blocked a request that targeted the Leads table.", 500);
  }
  const expected = collectionUrl();
  if (!url.startsWith(expected)) {
    throw new LeadError("Marketing Relationships only reads and writes its own table.", 500);
  }
}

function airtableMessage(error: unknown): string {
  if (typeof error === "string") return error.slice(0, 240);
  if (isRecord(error) && typeof error.message === "string") return error.message.slice(0, 240);
  return "";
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
    if (response.status === 401 || response.status === 403) {
      throw new LeadError(
        "Airtable refused the token. Check the token scopes and that it can access the Lead Pipeline base.",
        502,
      );
    }
    if (response.status === 404) throw new LeadError("That relationship is not on Marketing Relationships.", 404);
    if (response.status === 429) {
      throw new LeadError("Airtable is rate limiting requests. Wait a moment and try again.", 429);
    }
    throw new LeadError(message || "Airtable could not complete that request.", 502);
  }
  return body as T;
}

export async function listAirtableMarketing(): Promise<MarketingRelationship[]> {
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

  return records.map((record) => mapMarketingRecord(record));
}

export async function getAirtableMarketing(id: string): Promise<MarketingRelationship> {
  assertMarketingRecordId(id);
  const record = await airtableFetch<AirtableRecord>(`${collectionUrl()}/${id}`);
  return mapMarketingRecord(record);
}

export async function createAirtableMarketing(fields: Record<string, unknown>): Promise<MarketingRelationship> {
  const record = await airtableFetch<AirtableRecord>(collectionUrl(), {
    method: "POST",
    body: JSON.stringify({ fields, typecast: true }),
  });
  return mapMarketingRecord(record);
}

export async function patchAirtableMarketing(id: string, fields: Record<string, unknown>): Promise<MarketingRelationship> {
  assertMarketingRecordId(id);
  const record = await airtableFetch<AirtableRecord>(`${collectionUrl()}/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ fields, typecast: true }),
  });
  return mapMarketingRecord(record);
}

export async function deleteAirtableMarketing(id: string): Promise<void> {
  assertMarketingRecordId(id);
  await airtableFetch<{ id?: string }>(`${collectionUrl()}/${id}`, { method: "DELETE" });
}
