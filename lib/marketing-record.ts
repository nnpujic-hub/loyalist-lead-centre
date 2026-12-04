import type { MarketingWrite } from "@/lib/marketing-input";
import type { MarketingRelationship } from "@/lib/marketing-types";

/** Read-only formula on Marketing Relationships: `LAST_MODIFIED_TIME()` (`fld7AdeN2b2kZcYcC`). */
export const LAST_UPDATED_FIELD = "Last Updated At";

/** Read-only URL field on Marketing Relationships (`fldfm0bEDJfDm2wRA`). Never included in writes. */
export const MEDIA_OPTIONS_REPORT_FIELD = "Media Options Report";

export function resolveUpdatedAt(input: {
  lastUpdatedAt?: string | null;
  lastContactedAt?: string | null;
  createdTime?: string | null;
}): string | null {
  const lastUpdated = input.lastUpdatedAt?.trim();
  if (lastUpdated) return lastUpdated;
  const contacted = input.lastContactedAt?.trim();
  if (contacted) return contacted;
  const created = input.createdTime?.trim();
  return created || null;
}

type AirtableRecord = {
  id: string;
  createdTime?: string;
  fields?: Record<string, unknown>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (isRecord(value) && typeof value.name === "string") return value.name;
  return "";
}

export function mapMarketingRecord(record: AirtableRecord): MarketingRelationship {
  const fields = record.fields ?? {};
  const followUp = asString(fields["Next Follow-up"]).trim();
  const followUpDate = /^(\d{4}-\d{2}-\d{2})/.exec(followUp)?.[1] ?? null;
  const lastContacted = asString(fields["Last Contacted At"]).trim();
  const createdTime = record.createdTime?.trim() || null;
  const lastUpdated = asString(fields[LAST_UPDATED_FIELD]).trim();
  return {
    id: record.id,
    createdTime,
    updatedAt: resolveUpdatedAt({
      lastUpdatedAt: lastUpdated || null,
      lastContactedAt: lastContacted || null,
      createdTime,
    }),
    organization: asString(fields.Organization),
    contactName: asString(fields["Contact Name"]),
    roleTitle: asString(fields["Role / Title"]),
    relationshipType: asString(fields["Relationship Type"]),
    status: asString(fields.Status),
    phone: asString(fields.Phone),
    email: asString(fields.Email),
    website: asString(fields["Website / Social"]),
    location: asString(fields.Location),
    nextFollowUp: followUpDate,
    lastContactedAt: lastContacted || null,
    summary: asString(fields.Summary),
    notesLog: asString(fields["Notes Log"]),
    mediaOptionsReport: asString(fields[MEDIA_OPTIONS_REPORT_FIELD]).trim(),
  };
}

export function toAirtableFields(
  input: MarketingWrite,
  mode: "create" | "update",
  note: { notesLog: string; lastContactedAt: string } | null,
): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    Organization: input.organization,
    "Contact Name": input.contactName,
    "Role / Title": input.roleTitle,
    Location: input.location,
    Summary: input.summary,
    Status: input.status,
  };
  const optional: Record<string, string | null> = {
    "Relationship Type": input.relationshipType || null,
    Phone: input.phone || null,
    Email: input.email || null,
    "Website / Social": input.website || null,
    "Next Follow-up": input.nextFollowUp,
  };
  for (const [key, value] of Object.entries(optional)) {
    if (mode === "update" || value) fields[key] = value;
  }
  if (note) {
    fields["Notes Log"] = note.notesLog;
    fields["Last Contacted At"] = note.lastContactedAt;
  }
  return fields;
}
