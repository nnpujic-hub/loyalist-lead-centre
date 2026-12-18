import { createHash, timingSafeEqual } from "node:crypto";

import { LeadError } from "@/lib/errors";
import { formatActivityStamp, formatDateTime } from "@/lib/format";

/** RBS quote form embedded on ruralbuildingsolutions.ca/request-a-quote-1. */
export const RBS_QUOTE_FORM_ID = "250565325609055";

export const RBS_QUOTE_FORM_NAME = "RBS Website Quote Form";

/** Google Ads account 384-128-6686 campaign ids that should read as names on Leads. */
export const GOOGLE_ADS_CAMPAIGN_NAMES: Readonly<Record<string, string>> = {
  "23669008507": "RBS Search",
  "23100317251": "RBS Ontario",
};

export const GOOGLE_ADS = "Google Ads";
export const WEBSITE = "Website";

const MAX_BODY_BYTES = 1_000_000;

const ENVELOPE_KEYS = new Set([
  "formid",
  "submissionid",
  "formtitle",
  "rawrequest",
  "pretty",
  "ip",
  "username",
  "type",
  "webhookurl",
]);

export type JotformSubmission = {
  formId: string;
  submissionId: string;
  formTitle: string;
  fields: Record<string, unknown>;
  honeypot: boolean;
};

export type AirtableCreatePayload = {
  fields: Record<string, string>;
  typecast: true;
};

export function secretsMatch(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function requestSecrets(request: Request): string[] {
  const found: string[] = [];
  const header = request.headers.get("x-webhook-secret")?.trim();
  if (header) found.push(header);
  try {
    const token = new URL(request.url).searchParams.get("token")?.trim();
    if (token) found.push(token);
  } catch {
    return found;
  }
  return found;
}

export function googleCampaignName(utmCampaign: string): string {
  const trimmed = utmCampaign.trim();
  return GOOGLE_ADS_CAMPAIGN_NAMES[trimmed] ?? trimmed;
}

export function toAirtableCreatePayload(fields: Record<string, string>): AirtableCreatePayload {
  return { fields, typecast: true };
}

export async function readJotformSubmission(request: Request): Promise<JotformSubmission> {
  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new LeadError("The webhook body is too large.", 400);
  }
  const payload = await readPayload(request);
  return submissionFromPayload(payload);
}

export function buildLeadFields(submission: JotformSubmission, now = new Date()): Record<string, string> {
  const bag = indexFields(submission.fields);
  const name = personName(bag);
  const email = usableEmail(scalar(lookup(bag, ["email", "email_address", "your_email"])));
  const phone = clip(scalar(lookup(bag, ["phone", "phone_number", "mobile", "telephone"])), 80);
  const rawEmail = scalar(lookup(bag, ["email", "email_address", "your_email"]));
  if (!name && !email && !phone) {
    throw new LeadError("The submission did not include a name, email, or phone.", 400);
  }

  const address = addressParts(lookup(bag, ["address"]));
  const city = address.city || scalar(lookup(bag, ["city", "town"]));
  const province = address.province || scalar(lookup(bag, ["state", "province"]));
  const postal = address.postal || scalar(lookup(bag, ["postal", "postal_code", "zip", "zip_code"]));
  const country = address.country || scalar(lookup(bag, ["country"]));
  const street = [address.line1, address.line2].filter(Boolean).join(", ");

  const buildType = scalar(lookup(bag, ["type_of", "type_of_build", "building_type"]));
  const diyKits = scalar(lookup(bag, ["diy_kits"]));
  const diyOptions = scalar(lookup(bag, ["diy_options"]));
  const customBuilds = scalar(lookup(bag, ["custom_builds"]));
  const details = scalar(
    lookup(bag, ["provide_more", "provide_more_details", "project_details", "comments", "message", "details"]),
  );
  const size = sizeLine(
    scalar(lookup(bag, ["length"])),
    scalar(lookup(bag, ["width"])),
    scalar(lookup(bag, ["peak_height"])),
    scalar(lookup(bag, ["wall_height"])),
  );

  const utmSource = scalar(lookupAttribution(bag, "utm_source"));
  const utmCampaign = scalar(lookupAttribution(bag, "utm_campaign"));
  const utmAdGroup = scalar(lookupAttribution(bag, "utm_adgroup"));
  const utmTerm = scalar(lookupAttribution(bag, "utm_term"));
  const gclid = scalar(lookupAttribution(bag, "gclid"));
  const google = utmSource.toLowerCase() === "google" || gclid.length > 0;

  const notes = quoteNotes({
    street,
    city,
    province,
    country,
    buildType,
    diyKits,
    diyOptions,
    customBuilds,
    size,
    formId: submission.formId,
    submissionId: submission.submissionId,
    rawEmail: email ? "" : rawEmail,
  });

  const fields: Record<string, string> = {
    Name: clip(name || email || phone, 500),
    Source: google ? GOOGLE_ADS : WEBSITE,
    Platform: google ? GOOGLE_ADS : WEBSITE,
    "Lead Status": "Unread",
    "Form Name": clip(submission.formTitle, 300) || RBS_QUOTE_FORM_NAME,
    "Lead Created Time": formatDateTime(now.toISOString()),
    "Activity Log": `${formatActivityStamp(now)} · Quote received`,
  };
  if (email) fields.Email = email;
  if (phone) fields.Phone = phone;
  if (postal) fields["Postal Code"] = clip(postal, 40);
  if (details) fields["Client Comments"] = clip(details, 10_000);
  if (notes) fields.Notes = clip(notes, 20_000);
  if (google) {
    fields["Ad Name"] = clip(utmTerm || "Google Search", 500);
    const campaign = googleCampaignName(utmCampaign);
    if (campaign) fields["Campaign Name"] = clip(campaign, 500);
    if (utmAdGroup) fields["Ad Set Name"] = clip(utmAdGroup, 500);
  }
  return fields;
}

async function readPayload(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("application/json")) {
    return readJson(request);
  }
  if (contentType.includes("multipart/form-data") || contentType.includes("application/x-www-form-urlencoded")) {
    return readForm(request);
  }
  if (!contentType) {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw new LeadError("The webhook body is too large.", 400);
    const trimmed = text.trim();
    if (!trimmed) throw new LeadError("The webhook body could not be read.", 400);
    if (trimmed.startsWith("{")) return parseJsonObject(trimmed);
    return paramsToRecord(new URLSearchParams(text));
  }
  throw new LeadError("Unsupported webhook content type.", 400);
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    return parseJsonObject(await request.text());
  } catch (error) {
    if (error instanceof LeadError) throw error;
    throw new LeadError("The webhook body must be a JSON object.", 400);
  }
}

function parseJsonObject(text: string): Record<string, unknown> {
  if (text.length > MAX_BODY_BYTES) throw new LeadError("The webhook body is too large.", 400);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LeadError("The webhook body must be a JSON object.", 400);
  }
  if (!isRecord(parsed)) throw new LeadError("The webhook body must be a JSON object.", 400);
  return parsed;
}

async function readForm(request: Request): Promise<Record<string, unknown>> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new LeadError("The webhook body could not be read.", 400);
  }
  const record: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value !== "string") continue;
    const existing = record[key];
    if (typeof existing === "string") record[key] = [existing, value];
    else if (Array.isArray(existing)) existing.push(value);
    else record[key] = value;
  }
  return record;
}

function paramsToRecord(params: URLSearchParams): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [key, value] of params.entries()) {
    const existing = record[key];
    if (typeof existing === "string") record[key] = [existing, value];
    else if (Array.isArray(existing)) existing.push(value);
    else record[key] = value;
  }
  return record;
}

function submissionFromPayload(payload: Record<string, unknown>): JotformSubmission {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (ENVELOPE_KEYS.has(key.toLowerCase())) continue;
    fields[key] = value;
  }
  const raw = envelopeValue(payload, "rawRequest");
  if (typeof raw === "string" && raw.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new LeadError("The JotForm rawRequest was not valid JSON.", 400);
    }
    if (!isRecord(parsed)) throw new LeadError("The JotForm rawRequest was not valid JSON.", 400);
    Object.assign(fields, parsed);
  } else if (isRecord(raw)) {
    Object.assign(fields, raw);
  }

  return {
    formId: scalar(envelopeValue(payload, "formID")),
    submissionId: scalar(envelopeValue(payload, "submissionID")),
    formTitle: scalar(envelopeValue(payload, "formTitle")),
    fields,
    honeypot: honeypotTripped(payload) || honeypotTripped(fields),
  };
}

function honeypotTripped(record: Record<string, unknown>): boolean {
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === "website" && scalar(value)) return true;
  }
  return false;
}

function envelopeValue(payload: Record<string, unknown>, name: string): unknown {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(payload)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function indexFields(fields: Record<string, unknown>): Map<string, unknown> {
  const bag = new Map<string, unknown>();
  for (const [key, value] of Object.entries(fields)) {
    const norm = normalizeKey(key);
    if (!norm || isBlank(value) || bag.has(norm)) continue;
    bag.set(norm, value);
  }
  return bag;
}

function lookup(bag: Map<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    const value = bag.get(normalizeKey(name));
    if (!isBlank(value)) return value;
  }
  return undefined;
}

function lookupAttribution(bag: Map<string, unknown>, name: string): unknown {
  const exact = bag.get(name);
  if (!isBlank(exact)) return exact;
  for (const [key, value] of bag) {
    if (key.endsWith(`_${name}`) && !isBlank(value)) return value;
  }
  return undefined;
}

function personName(bag: Map<string, unknown>): string {
  const named = scalar(lookup(bag, ["name", "full_name", "your_name", "contact_name"]));
  if (named) return named;
  const first = scalar(lookup(bag, ["first", "first_name", "name_first"]));
  const last = scalar(lookup(bag, ["last", "last_name", "name_last"]));
  return [first, last].filter(Boolean).join(" ");
}

type AddressParts = {
  line1: string;
  line2: string;
  city: string;
  province: string;
  postal: string;
  country: string;
};

function addressParts(value: unknown): AddressParts {
  const record = asRecord(value);
  if (!record) {
    return { line1: "", line2: "", city: "", province: "", postal: "", country: "" };
  }
  return {
    line1: scalar(record.addr_line1 ?? record.line1 ?? record.street),
    line2: scalar(record.addr_line2 ?? record.line2),
    city: scalar(record.city),
    province: scalar(record.state ?? record.province),
    postal: scalar(record.postal ?? record.zip),
    country: scalar(record.country),
  };
}

function quoteNotes(input: {
  street: string;
  city: string;
  province: string;
  country: string;
  buildType: string;
  diyKits: string;
  diyOptions: string;
  customBuilds: string;
  size: string;
  formId: string;
  submissionId: string;
  rawEmail: string;
}): string {
  const rbs = !input.formId || input.formId === RBS_QUOTE_FORM_ID;
  const lines: string[] = [rbs ? "From the RBS quote form" : "From a JotForm quote form"];
  const place = [input.city, input.province].filter(Boolean).join(", ");
  const location = [input.street, place].filter(Boolean);
  if (input.country && input.country.toLowerCase() !== "canada") location.push(input.country);
  if (location.length > 0) lines.push(`Location: ${location.join(", ")}`);
  if (input.buildType) lines.push(`Type of build: ${input.buildType}`);
  if (input.diyKits) lines.push(`DIY kit: ${input.diyKits}`);
  if (input.customBuilds) lines.push(`Custom build: ${input.customBuilds}`);
  if (input.diyOptions) lines.push(`Options: ${input.diyOptions}`);
  if (input.size) lines.push(`Size: ${input.size}`);
  if (input.rawEmail) lines.push(`Email: ${input.rawEmail}`);
  if (/^\d{4,30}$/.test(input.submissionId)) lines.push(`JotForm submission ${input.submissionId}`);
  return lines.join("\n");
}

function sizeLine(length: string, width: string, peak: string, wall: string): string {
  const parts: string[] = [];
  if (length) parts.push(`${length} ft long`);
  if (width) parts.push(`${width} ft wide`);
  if (peak) parts.push(`peak ${peak} ft`);
  if (wall) parts.push(`walls ${wall} ft`);
  return parts.join(", ");
}

function normalizeKey(key: string): string {
  const withBrackets = key.replace(/\[\]/g, "").replace(/\[([^\]]*)\]/g, (_match, inner: string) => (inner ? `_${inner}` : ""));
  const withoutQuestion = withBrackets.replace(/^q\d+_/, "");
  const camel = withoutQuestion.replace(/([a-z0-9])([A-Z])/g, "$1_$2");
  return camel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/([a-z])\d+$/, "$1");
}

function scalar(value: unknown): string {
  if (typeof value === "string") return decodeMaybe(value).trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) return value.map((item) => scalar(item)).filter(Boolean).join(", ");
  const record = asRecord(value);
  if (!record) return "";
  const full = scalar(record.full);
  if (full) return full;
  const first = scalar(record.first);
  const last = scalar(record.last);
  if (first || last) return [first, last].filter(Boolean).join(" ");
  return "";
}

function decodeMaybe(value: string): string {
  if (!/%[0-9a-fA-F]{2}/.test(value)) return value;
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

function usableEmail(value: string): string {
  const email = value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
  return email.slice(0, 320);
}

function clip(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max);
}

function isBlank(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (typeof value === "number") return false;
  if (Array.isArray(value)) return value.every((item) => isBlank(item));
  if (isRecord(value)) return Object.values(value).every((item) => isBlank(item));
  return false;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
