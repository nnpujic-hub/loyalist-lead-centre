import type { AdvertisingWrite } from "@/lib/advertising-input";
import type { StoredAdvertisingEntry } from "@/lib/advertising-types";

/** Raised when a list cannot be read. The desk still shows the verified seed. */
export class AdvertisingReadError extends Error {
  notice: string;

  constructor(notice: string) {
    super(notice);
    this.name = "AdvertisingReadError";
    this.notice = notice;
  }
}

export type AdvertisingAirtable = {
  list(): Promise<StoredAdvertisingEntry[]>;
  create(input: AdvertisingWrite & { seedId: string | null; deleted: boolean }): Promise<StoredAdvertisingEntry>;
  update(id: string, input: AdvertisingWrite & { seedId: string | null; deleted: boolean }): Promise<StoredAdvertisingEntry>;
  remove(id: string): Promise<void>;
};
