import { AdvertisingReadError, type AdvertisingAirtable } from "@/lib/advertising-client";
import { entryToWrite, parseAdvertisingWrite, type AdvertisingWrite } from "@/lib/advertising-input";
import {
  verifiedAdvertisingEntries,
  verifiedAdvertisingTaxBasis,
  verifiedReconciliationNotes,
} from "@/lib/advertising-seed";
import type {
  AdvertisingEntry,
  AdvertisingListResponse,
  AdvertisingResponse,
  AdvertisingStorage,
  StoredAdvertisingEntry,
} from "@/lib/advertising-types";
import { LeadError } from "@/lib/errors";

const AIRTABLE_ID = /^rec[A-Za-z0-9]{14}$/;
const SEED_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type AdvertisingDeps = {
  mode: "demo" | "airtable";
  client: AdvertisingAirtable | null;
};

type MemoryRecord = StoredAdvertisingEntry;

const demoMemory = new Map<string, MemoryRecord>();
let demoSequence = 0;

export function resetAdvertisingMemoryForTests(): void {
  demoMemory.clear();
  demoSequence = 0;
}

function demoId(): string {
  demoSequence += 1;
  return `rec${String(demoSequence).padStart(14, "0")}`;
}

function assertEntryId(id: string): void {
  if (AIRTABLE_ID.test(id) || SEED_ID.test(id)) return;
  throw new LeadError("That ad could not be found.", 404);
}

function publicEntry(entry: StoredAdvertisingEntry): AdvertisingEntry {
  return {
    id: entry.id,
    seedId: entry.seedId,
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
    persisted: entry.persisted,
  };
}

function merge(records: readonly StoredAdvertisingEntry[]): AdvertisingEntry[] {
  const seed = verifiedAdvertisingEntries();
  const seedIds = new Set(seed.map((entry) => entry.id));
  const byName = new Map(seed.map((entry) => [entry.name, entry.id]));
  const overrides = new Map<string, StoredAdvertisingEntry>();
  const extras: StoredAdvertisingEntry[] = [];

  for (const record of records) {
    const linked = record.seedId && seedIds.has(record.seedId) ? record.seedId : byName.get(record.name);
    if (linked && seedIds.has(linked)) {
      overrides.set(linked, { ...record, seedId: linked });
      continue;
    }
    if (!record.deleted) extras.push(record);
  }

  const merged: AdvertisingEntry[] = [];
  for (const entry of seed) {
    const override = overrides.get(entry.id);
    if (override?.deleted) continue;
    if (override) merged.push(publicEntry(override));
    else merged.push(entry);
  }
  for (const extra of extras) merged.push(publicEntry(extra));
  return merged;
}

async function readOverlay(deps: AdvertisingDeps): Promise<{ records: StoredAdvertisingEntry[]; notice: string | null; storage: AdvertisingStorage }> {
  if (deps.mode === "demo") {
    return { records: [...demoMemory.values()], notice: null, storage: "demo" };
  }
  if (!deps.client) {
    return {
      records: [],
      notice: "Airtable is not configured. Showing the verified advertising log.",
      storage: "seed",
    };
  }
  try {
    const records = await deps.client.list();
    return { records, notice: null, storage: "airtable" };
  } catch (error) {
    if (error instanceof LeadError) throw error;
    if (error instanceof AdvertisingReadError) {
      return { records: [], notice: error.notice, storage: "seed" };
    }
    console.error(error);
    return {
      records: [],
      notice: "Airtable could not be read. Showing the verified advertising log.",
      storage: "seed",
    };
  }
}

function listPayload(entries: AdvertisingEntry[], storage: AdvertisingStorage, notice: string | null): AdvertisingListResponse {
  return {
    demo: storage === "demo",
    storage,
    generatedAt: new Date().toISOString(),
    currency: "CAD",
    taxBasis: verifiedAdvertisingTaxBasis(),
    entries,
    reconciliationNotes: verifiedReconciliationNotes(),
    notice,
  };
}

export async function listAdvertisingEntries(deps: AdvertisingDeps): Promise<AdvertisingListResponse> {
  const overlay = await readOverlay(deps);
  return listPayload(merge(overlay.records), overlay.storage, overlay.notice);
}

export async function getAdvertisingEntry(id: string, deps: AdvertisingDeps): Promise<AdvertisingResponse> {
  assertEntryId(id);
  const list = await listAdvertisingEntries(deps);
  const entry = list.entries.find((item) => item.id === id);
  if (!entry) throw new LeadError("That ad could not be found.", 404);
  return {
    demo: list.demo,
    storage: list.storage,
    generatedAt: list.generatedAt,
    entry,
  };
}

function requireWritable(deps: AdvertisingDeps): AdvertisingAirtable | "demo" {
  if (deps.mode === "demo") return "demo";
  if (!deps.client) {
    throw new LeadError(
      "Create an Advertising table in the Lead Pipeline base, or set AIRTABLE_ADVERTISING_TABLE_ID, before saving ads. The verified log is still visible, and Leads were not changed.",
      503,
    );
  }
  return deps.client;
}

function storedFromWrite(
  id: string,
  seedId: string | null,
  input: AdvertisingWrite,
  deleted: boolean,
): StoredAdvertisingEntry {
  return {
    id,
    seedId,
    ...input,
    persisted: true,
    deleted,
  };
}

function rememberDemo(record: StoredAdvertisingEntry): AdvertisingEntry {
  if (record.seedId) {
    for (const [key, existing] of demoMemory) {
      if (key !== record.id && existing.seedId === record.seedId) demoMemory.delete(key);
    }
  }
  demoMemory.set(record.id, record);
  return publicEntry(record);
}

export async function createAdvertisingEntry(body: unknown, deps: AdvertisingDeps): Promise<AdvertisingResponse> {
  const input = parseAdvertisingWrite(body);
  const writable = requireWritable(deps);
  const entry =
    writable === "demo"
      ? rememberDemo(storedFromWrite(demoId(), null, input, false))
      : publicEntry(await writable.create({ ...input, seedId: null, deleted: false }));
  return {
    demo: deps.mode === "demo",
    storage: deps.mode === "demo" ? "demo" : "airtable",
    generatedAt: new Date().toISOString(),
    entry,
  };
}

export async function updateAdvertisingEntry(id: string, body: unknown, deps: AdvertisingDeps): Promise<AdvertisingResponse> {
  assertEntryId(id);
  const input = parseAdvertisingWrite(body);
  const existing = (await listAdvertisingEntries(deps)).entries.find((item) => item.id === id);
  if (!existing) throw new LeadError("That ad could not be found.", 404);
  const writable = requireWritable(deps);
  const seedId = existing.seedId;
  let entry: AdvertisingEntry;
  if (writable === "demo") {
    if (AIRTABLE_ID.test(existing.id)) {
      entry = rememberDemo(storedFromWrite(existing.id, seedId, input, false));
    } else {
      const previous = [...demoMemory.values()].find((record) => record.seedId === existing.id && !record.deleted);
      const nextId = previous?.id ?? demoId();
      entry = rememberDemo(storedFromWrite(nextId, existing.seedId ?? existing.id, input, false));
    }
  } else if (AIRTABLE_ID.test(existing.id)) {
    entry = publicEntry(await writable.update(existing.id, { ...input, seedId, deleted: false }));
  } else {
    entry = publicEntry(await writable.create({ ...input, seedId: existing.seedId ?? existing.id, deleted: false }));
  }
  return {
    demo: deps.mode === "demo",
    storage: deps.mode === "demo" ? "demo" : "airtable",
    generatedAt: new Date().toISOString(),
    entry,
  };
}

export async function deleteAdvertisingEntry(id: string, deps: AdvertisingDeps): Promise<void> {
  assertEntryId(id);
  const existing = (await listAdvertisingEntries(deps)).entries.find((item) => item.id === id);
  if (!existing) throw new LeadError("That ad could not be found.", 404);
  const writable = requireWritable(deps);
  const write = { ...entryToWrite(existing), seedId: existing.seedId, deleted: true };
  if (writable === "demo") {
    if (existing.seedId) {
      const nextId = AIRTABLE_ID.test(existing.id) ? existing.id : demoId();
      rememberDemo(storedFromWrite(nextId, existing.seedId, entryToWrite(existing), true));
      return;
    }
    demoMemory.delete(existing.id);
    return;
  }
  if (existing.seedId && AIRTABLE_ID.test(existing.id)) {
    await writable.update(existing.id, write);
    return;
  }
  if (existing.seedId) {
    await writable.create({ ...entryToWrite(existing), seedId: existing.seedId, deleted: true });
    return;
  }
  await writable.remove(existing.id);
}
