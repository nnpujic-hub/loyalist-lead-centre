import { LeadError } from "@/lib/errors";
import { isRelationshipStatus, isRelationshipType } from "@/lib/marketing-types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITS = {
  organization: 180,
  contactName: 120,
  roleTitle: 120,
  phone: 40,
  email: 200,
  website: 500,
  location: 180,
  summary: 10_000,
  note: 4_000,
} as const;

export type MarketingWrite = {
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
  summary: string;
};

export type MarketingCreate = MarketingWrite & {
  initialNote: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(body: Record<string, unknown>, key: string, label: string, max: number, required = false): string {
  const value = body[key];
  if (value == null || value === "") {
    if (required) throw new LeadError(`${label} is required.`);
    return "";
  }
  if (typeof value !== "string") throw new LeadError(`${label} needs to be text.`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new LeadError(`${label} is required.`);
    return "";
  }
  if (trimmed.length > max) throw new LeadError(`${label} needs to be ${max} characters or fewer.`);
  return trimmed;
}

function isRealDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function followUp(body: Record<string, unknown>): string | null {
  const value = body.nextFollowUp;
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !isRealDate(value)) {
    throw new LeadError("Next follow-up needs to be a real date.");
  }
  return value;
}

function website(body: Record<string, unknown>): string {
  const raw = text(body, "website", "Website / social", LIMITS.website);
  if (!raw) return "";
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new LeadError("Enter a valid website or social link.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new LeadError("Website links need to start with http or https.");
  }
  if (url.toString().length > LIMITS.website) {
    throw new LeadError(`Website / social needs to be ${LIMITS.website} characters or fewer.`);
  }
  return url.toString();
}

function email(body: Record<string, unknown>): string {
  const value = text(body, "email", "Email", LIMITS.email);
  if (value && !EMAIL.test(value)) throw new LeadError("Enter a valid email address.");
  return value;
}

function relationshipType(body: Record<string, unknown>): string {
  const value = text(body, "relationshipType", "Relationship type", 80);
  if (!value) return "";
  if (!isRelationshipType(value)) throw new LeadError("Choose a relationship type from the list.");
  return value;
}

function status(body: Record<string, unknown>, fallback: string): string {
  const value = body.status;
  if (value == null || value === "") return fallback;
  if (typeof value !== "string" || !isRelationshipStatus(value.trim())) {
    throw new LeadError("Choose a status from the list.");
  }
  return value.trim();
}

function write(body: Record<string, unknown>, fallbackStatus: string): MarketingWrite {
  return {
    organization: text(body, "organization", "Organization", LIMITS.organization, true),
    contactName: text(body, "contactName", "Contact name", LIMITS.contactName),
    roleTitle: text(body, "roleTitle", "Role / title", LIMITS.roleTitle),
    relationshipType: relationshipType(body),
    status: status(body, fallbackStatus),
    phone: text(body, "phone", "Phone", LIMITS.phone),
    email: email(body),
    website: website(body),
    location: text(body, "location", "Location", LIMITS.location),
    nextFollowUp: followUp(body),
    summary: text(body, "summary", "Summary", LIMITS.summary),
  };
}

export function parseMarketingCreate(body: unknown): MarketingCreate {
  if (!isRecord(body)) throw new LeadError("The form could not be read. Check the fields and try again.");
  return {
    ...write(body, "Prospect"),
    initialNote: text(body, "initialNote", "Initial note", LIMITS.note),
  };
}

export function parseMarketingUpdate(body: unknown): MarketingWrite {
  if (!isRecord(body)) throw new LeadError("The form could not be read. Check the fields and try again.");
  return write(body, "Prospect");
}

export function parseMarketingNote(body: unknown): string {
  if (!isRecord(body)) throw new LeadError("The note could not be read. Try again.");
  const value = text(body, "text", "Note", LIMITS.note, true);
  return value;
}
