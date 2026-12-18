import raw from "../data/rbs-advertising-log.json";

import { isAdPlatform, isAdStatus, type AdvertisingEntry } from "@/lib/advertising-types";

type RawEntry = {
  id: string;
  name: string;
  platform: string;
  channelDetail: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  dateLabel: string;
  costCad: number | null;
  costNotes: string;
  source: string;
  notes: string;
};

function asEntry(entry: RawEntry): AdvertisingEntry {
  if (!isAdPlatform(entry.platform)) {
    throw new Error(`Verified advertising seed has an unknown platform on ${entry.id}.`);
  }
  if (!isAdStatus(entry.status)) {
    throw new Error(`Verified advertising seed has an unknown status on ${entry.id}.`);
  }
  return {
    id: entry.id,
    seedId: entry.id,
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
    persisted: false,
  };
}

const entries = (raw.entries as RawEntry[]).map(asEntry);

export function verifiedAdvertisingEntries(): AdvertisingEntry[] {
  return entries.map((entry) => ({ ...entry }));
}

export function verifiedAdvertisingTaxBasis(): string {
  return raw.taxBasis;
}

export function verifiedReconciliationNotes(): string[] {
  return [...raw.summary.reconciliationNotes];
}
