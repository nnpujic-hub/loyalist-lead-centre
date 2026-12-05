import { formatDate, formatDateTime, TORONTO, torontoToday } from "@/lib/format";
import type { MarketingRelationship } from "@/lib/marketing-types";

export type FollowUpState = "overdue" | "due" | "upcoming" | "none";

const FOLLOW_UP_RANK: Record<FollowUpState, number> = {
  overdue: 0,
  due: 1,
  upcoming: 2,
  none: 3,
};

export function followUpState(date: string | null | undefined, today = torontoToday()): FollowUpState {
  if (!date) return "none";
  if (date < today) return "overdue";
  if (date === today) return "due";
  return "upcoming";
}

export function followUpLabel(date: string | null, today = torontoToday()): string {
  if (!date) return "No follow-up";
  const formatted = formatDate(date);
  const state = followUpState(date, today);
  if (state === "overdue") return `Overdue · ${formatted}`;
  if (state === "due") return `Due today · ${formatted}`;
  return `Follow-up ${formatted}`;
}

export function contactLine(contactName: string, roleTitle: string): string {
  const name = contactName.trim();
  const role = roleTitle.trim();
  if (name && role) return `${name} · ${role}`;
  if (name) return name;
  if (role) return role;
  return "No point of contact";
}

export function phoneHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits ? `tel:${digits}` : "";
}

export function emailHref(email: string): string {
  const trimmed = email.trim();
  return trimmed ? `mailto:${trimmed}` : "";
}

export function websiteHref(website: string): string {
  const trimmed = website.trim();
  if (!trimmed) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** RBS 2027 media options report, linked from the top of the Marketing Relationships tab. */
export const MEDIA_OPTIONS_REPORT = {
  title: "RBS 2027 Media Options: Reach, Pricing & Schedule",
  href: "https://cursor.com/canvas/store-02b14b4a-e19b-42e6-988a-2035c04e2865/26c180c1-58c4-4d88-b389-d79e7f48f558",
} as const;

/** Only http(s) links from the Media Options Report field are rendered. */
export function reportHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return "";
  return `https://${trimmed}`;
}

export function formatTorontoDay(value: string | null | undefined): string {
  if (!value) return "Unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TORONTO,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function exactTorontoTime(value: string | null | undefined): string {
  if (!value) return "Unknown";
  const formatted = formatDateTime(value);
  return formatted === "—" ? "Unknown" : `${formatted} ET`;
}

export function recordTiming(item: { createdTime: string | null; updatedAt: string | null }): {
  summary: string;
  exact: string;
  createdDay: string;
  updatedWhen: string;
  createdExact: string;
  updatedExact: string;
} {
  const updated = item.updatedAt || item.createdTime;
  const createdDay = formatTorontoDay(item.createdTime);
  const updatedWhen = updated ? formatDateTime(updated) : "Unknown";
  const createdExact = exactTorontoTime(item.createdTime);
  const updatedExact = exactTorontoTime(updated);
  return {
    summary: `Created ${createdDay} · Updated ${updatedWhen === "—" ? "Unknown" : updatedWhen}`,
    exact: `Created ${createdExact} · Updated ${updatedExact}`,
    createdDay,
    updatedWhen: updatedWhen === "—" ? "Unknown" : updatedWhen,
    createdExact,
    updatedExact,
  };
}

export function contactedLabel(lastContactedAt: string | null, createdTime: string | null): string {
  if (lastContactedAt) return `Last contacted ${formatDateTime(lastContactedAt)}`;
  if (createdTime) return `Added ${formatDateTime(createdTime)}`;
  return "Not contacted yet";
}

export function matchesMarketingQuery(item: MarketingRelationship, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const haystack = [item.organization, item.contactName, item.location, item.summary].join(" ").toLowerCase();
  return haystack.includes(trimmed);
}

export function compareRelationships(a: MarketingRelationship, b: MarketingRelationship, today = torontoToday()): number {
  const byRank = FOLLOW_UP_RANK[followUpState(a.nextFollowUp, today)] - FOLLOW_UP_RANK[followUpState(b.nextFollowUp, today)];
  if (byRank !== 0) return byRank;
  if (a.nextFollowUp && b.nextFollowUp && a.nextFollowUp !== b.nextFollowUp) {
    return a.nextFollowUp < b.nextFollowUp ? -1 : 1;
  }
  const byName = a.organization.localeCompare(b.organization, "en-CA", { sensitivity: "base" });
  if (byName !== 0) return byName;
  return a.id.localeCompare(b.id);
}
