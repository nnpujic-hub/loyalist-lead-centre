import "server-only";

import {
  createAirtableMarketing,
  deleteAirtableMarketing,
  getAirtableMarketing,
  listAirtableMarketing,
  patchAirtableMarketing,
} from "@/lib/marketing-airtable";
import {
  demoAddMarketingNote,
  demoCreateMarketing,
  demoDeleteMarketing,
  demoGetMarketing,
  demoListMarketing,
  demoUpdateMarketing,
} from "@/lib/marketing-demo";
import { parseMarketingCreate, parseMarketingNote, parseMarketingUpdate } from "@/lib/marketing-input";
import { prependNote } from "@/lib/marketing-notes";
import { toAirtableFields } from "@/lib/marketing-record";
import type { MarketingListResponse, MarketingRelationship, MarketingResponse } from "@/lib/marketing-types";
import { compareRelationships } from "@/lib/marketing-view";

function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

function sorted(items: MarketingRelationship[]): MarketingRelationship[] {
  return items.slice().sort(compareRelationships);
}

function response(relationship: MarketingRelationship, demo: boolean): MarketingResponse {
  return {
    demo,
    generatedAt: new Date().toISOString(),
    relationship,
  };
}

export async function listMarketing(): Promise<MarketingListResponse> {
  const demo = isDemoMode();
  const relationships = demo ? demoListMarketing() : await listAirtableMarketing();
  return {
    demo,
    generatedAt: new Date().toISOString(),
    relationships: sorted(relationships),
  };
}

export async function getMarketing(id: string): Promise<MarketingResponse> {
  if (isDemoMode()) return response(demoGetMarketing(id), true);
  return response(await getAirtableMarketing(id), false);
}

export async function createMarketing(body: unknown): Promise<MarketingResponse> {
  const input = parseMarketingCreate(body);
  const now = new Date();
  if (isDemoMode()) return response(demoCreateMarketing(input, now), true);
  const note = input.initialNote.trim();
  const relationship = await createAirtableMarketing(
    toAirtableFields(
      input,
      "create",
      note ? { notesLog: prependNote("", note, now), lastContactedAt: now.toISOString() } : null,
    ),
  );
  return response(relationship, false);
}

export async function updateMarketing(id: string, body: unknown): Promise<MarketingResponse> {
  const input = parseMarketingUpdate(body);
  if (isDemoMode()) return response(demoUpdateMarketing(id, input), true);
  return response(await patchAirtableMarketing(id, toAirtableFields(input, "update", null)), false);
}

export async function addMarketingNote(id: string, body: unknown): Promise<MarketingResponse> {
  const text = parseMarketingNote(body);
  const now = new Date();
  if (isDemoMode()) return response(demoAddMarketingNote(id, text, now), true);
  const existing = await getAirtableMarketing(id);
  const relationship = await patchAirtableMarketing(id, {
    "Notes Log": prependNote(existing.notesLog, text, now),
    "Last Contacted At": now.toISOString(),
  });
  return response(relationship, false);
}

export async function deleteMarketing(id: string): Promise<void> {
  if (isDemoMode()) {
    demoDeleteMarketing(id);
    return;
  }
  await deleteAirtableMarketing(id);
}
