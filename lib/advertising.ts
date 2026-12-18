import "server-only";

import { createAirtableAdvertising } from "@/lib/advertising-airtable";
import {
  createAdvertisingEntry,
  deleteAdvertisingEntry,
  getAdvertisingEntry,
  listAdvertisingEntries,
  updateAdvertisingEntry,
  type AdvertisingDeps,
} from "@/lib/advertising-service";
import type { AdvertisingListResponse, AdvertisingResponse } from "@/lib/advertising-types";

function deps(): AdvertisingDeps {
  if (process.env.DEMO_MODE === "true") return { mode: "demo", client: null };
  const token = process.env.AIRTABLE_TOKEN?.trim();
  const baseId = process.env.AIRTABLE_BASE_ID?.trim();
  if (!token || !baseId) return { mode: "airtable", client: null };
  return { mode: "airtable", client: createAirtableAdvertising() };
}

export function listAdvertising(): Promise<AdvertisingListResponse> {
  return listAdvertisingEntries(deps());
}

export function getAdvertising(id: string): Promise<AdvertisingResponse> {
  return getAdvertisingEntry(id, deps());
}

export function createAdvertising(body: unknown): Promise<AdvertisingResponse> {
  return createAdvertisingEntry(body, deps());
}

export function updateAdvertising(id: string, body: unknown): Promise<AdvertisingResponse> {
  return updateAdvertisingEntry(id, body, deps());
}

export function deleteAdvertising(id: string): Promise<void> {
  return deleteAdvertisingEntry(id, deps());
}
