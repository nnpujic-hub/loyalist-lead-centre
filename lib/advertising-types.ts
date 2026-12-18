export const AD_PLATFORMS = ["Meta", "Google Ads", "Print", "Partner"] as const;
export const AD_STATUSES = ["Active", "Planned", "Completed", "Paused"] as const;

export type AdPlatform = (typeof AD_PLATFORMS)[number];
export type AdStatus = (typeof AD_STATUSES)[number];

/** Nick's cutoff: every ad dollar from November 2026 forward. */
export const SCOPE_START = "2026-11-01";

export function isAdPlatform(value: string): value is AdPlatform {
  return (AD_PLATFORMS as readonly string[]).includes(value);
}

export function isAdStatus(value: string): value is AdStatus {
  return (AD_STATUSES as readonly string[]).includes(value);
}

export type AdvertisingEntry = {
  id: string;
  /** Set when this row is, or overrides, a verified seed entry. */
  seedId: string | null;
  name: string;
  platform: AdPlatform;
  channelDetail: string;
  status: AdStatus;
  startDate: string | null;
  endDate: string | null;
  dateLabel: string;
  /** Pre-tax CAD. Null means the cost is not known yet. */
  costCad: number | null;
  costNotes: string;
  source: string;
  notes: string;
  /** True once the row has been saved on the Advertising table. */
  persisted: boolean;
};

export type StoredAdvertisingEntry = AdvertisingEntry & {
  /** Hides the matching verified seed row without deleting the seed file. */
  deleted: boolean;
};

export type AdvertisingStorage = "airtable" | "seed" | "demo";

export type AdvertisingListResponse = {
  demo: boolean;
  storage: AdvertisingStorage;
  generatedAt: string;
  currency: "CAD";
  taxBasis: string;
  entries: AdvertisingEntry[];
  reconciliationNotes: string[];
  notice: string | null;
};

export type AdvertisingResponse = {
  demo: boolean;
  storage: AdvertisingStorage;
  generatedAt: string;
  entry: AdvertisingEntry;
};
