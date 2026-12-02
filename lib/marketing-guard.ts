import { LeadError } from "@/lib/errors";

/** META Leads is the sales automation source. Marketing never calls it. */
export const META_LEADS_TABLE_ID = "tblMGnUG41Di1ptCC";

/** Sales Leads table. Marketing never reads or writes it. */
export const SALES_LEADS_TABLE_ID = "tbl8sXU8IpSP5fGHt";

export const DEFAULT_MARKETING_TABLE_ID = "tblAXIk5T4wOIWLho";

const TABLE_ID = /^tbl[A-Za-z0-9]{14}$/;

export function resolveMarketingTableId(configured: string | undefined, leadsTableId?: string): string {
  const id = configured?.trim() || DEFAULT_MARKETING_TABLE_ID;
  if (!TABLE_ID.test(id)) {
    throw new LeadError("AIRTABLE_MARKETING_TABLE_ID is not a valid Airtable table id.", 500);
  }
  if (id === META_LEADS_TABLE_ID) {
    throw new LeadError("Marketing Relationships never reads or writes the META Leads table.", 500);
  }
  if (id === SALES_LEADS_TABLE_ID || (leadsTableId && id === leadsTableId.trim())) {
    throw new LeadError("Marketing Relationships never reads or writes the Leads table.", 500);
  }
  return id;
}
