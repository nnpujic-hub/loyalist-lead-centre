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
  createdTime: string | null;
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
