export const RELATIONSHIP_TYPES = [
  "Referral Partner",
  "Supplier / Vendor",
  "Local Business",
  "Media / Sponsorship",
  "Community / Association",
  "Other",
] as const;

export const RELATIONSHIP_STATUSES = [
  "Prospect",
  "Outreach Sent",
  "In Discussion",
  "Active Partner",
  "On Hold",
  "Inactive",
] as const;

export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];
export type RelationshipStatus = (typeof RELATIONSHIP_STATUSES)[number];

export function isRelationshipType(value: string): value is RelationshipType {
  return (RELATIONSHIP_TYPES as readonly string[]).includes(value);
}

export function isRelationshipStatus(value: string): value is RelationshipStatus {
  return (RELATIONSHIP_STATUSES as readonly string[]).includes(value);
}

export type MarketingRelationship = {
  id: string;
  /** Airtable `record.createdTime`. Shown as Created. */
  createdTime: string | null;
  /**
   * Airtable formula `Last Updated At` (`LAST_MODIFIED_TIME()`).
   * Falls back to Last Contacted At, then createdTime, when the formula is empty.
   */
  updatedAt: string | null;
  organization: string;
  contactName: string;
  roleTitle: string;
  relationshipType: string;
  status: string;
  phone: string;
  email: string;
  website: string;
  location: string;
  nextFollowUp: string | null;
  lastContactedAt: string | null;
  summary: string;
  notesLog: string;
  /**
   * Airtable URL field `Media Options Report` (`fldfm0bEDJfDm2wRA`). Read only:
   * the app shows it as a link and never writes it back.
   */
  mediaOptionsReport: string;
};

export type MarketingListResponse = {
  demo: boolean;
  generatedAt: string;
  relationships: MarketingRelationship[];
};

export type MarketingResponse = {
  demo: boolean;
  generatedAt: string;
  relationship: MarketingRelationship;
};
