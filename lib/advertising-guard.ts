import { LeadError } from "@/lib/errors";
import { DEFAULT_MARKETING_TABLE_ID, META_LEADS_TABLE_ID, SALES_LEADS_TABLE_ID } from "@/lib/marketing-guard";

/** Used when AIRTABLE_ADVERTISING_TABLE_ID is unset. Airtable accepts the table name in the URL. */
export const DEFAULT_ADVERTISING_TABLE = "Advertising";

const TABLE_ID = /^tbl[A-Za-z0-9]{14}$/;

const FORBIDDEN_NAMES = new Set(["leads", "meta leads", "marketing relationships"]);

const FORBIDDEN_IDS = new Set([META_LEADS_TABLE_ID, SALES_LEADS_TABLE_ID, DEFAULT_MARKETING_TABLE_ID]);

export function resolveAdvertisingTable(configured: string | undefined, leadsTableId?: string): string {
  const value = configured?.trim() || DEFAULT_ADVERTISING_TABLE;
  const leads = leadsTableId?.trim();
  if (FORBIDDEN_IDS.has(value) || (leads && value === leads) || FORBIDDEN_NAMES.has(value.toLowerCase())) {
    throw new LeadError("Advertising never reads or writes Leads, META Leads, or Marketing Relationships.", 500);
  }
  if (value.startsWith("tbl") && !TABLE_ID.test(value)) {
    throw new LeadError(
      "AIRTABLE_ADVERTISING_TABLE_ID is not a valid Airtable table id. Use a table id or the name Advertising.",
      500,
    );
  }
  return value;
}
