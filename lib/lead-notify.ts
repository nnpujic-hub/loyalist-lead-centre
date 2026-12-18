import { createHash, timingSafeEqual } from "node:crypto";

import { isRecordId } from "@/lib/errors";
import { platformLabel } from "@/lib/lead-view";

export const DEFAULT_NOTIFY_EMAIL = "bob@ruralbuildingsolutions.ca";
export const DEFAULT_LEAD_CENTRE_URL = "https://loyalist-lead-centre.vercel.app";
/** Poller ignores Leads rows created before this unless NEW_LEAD_NOTIFY_SINCE overrides it. */
export const DEFAULT_NOTIFY_SINCE = "2026-12-18T00:00:00.000Z";
export const DEFAULT_LOOKBACK_HOURS = 36;
export const MAX_LOOKBACK_HOURS = 168;
export const NOTIFICATION_SENT_AT_FIELD = "Notification Sent At";
export const NOTIFICATION_CLAIM_FIELD = "Notification Claim";
export const CLAIM_TTL_MS = 10 * 60 * 1000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const CLAIM_VALUE = /^(pending|sent):([A-Za-z0-9_-]{8,80}):(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)$/;
const MAX_RECIPIENTS = 10;
const MAX_DETAILS = 4000;
const BLANK = "—";

export type NotifyEnv = Record<string, string | undefined>;

export type NotifyLead = {
  id: string;
  createdTime: string | null;
  name: string;
  phone: string;
  email: string;
  location: string;
  source: string;
  platform: string;
  platformName: string;
  campaignName: string;
  adName: string;
  adSetName: string;
  formName: string;
  clientComments: string;
  notes: string;
  notificationSentAt: string | null;
  notificationClaim: string | null;
};

export type LeadEmail = {
  to: string[];
  from: string;
  subject: string;
  html: string;
  text: string;
};

export type NotifyResult = {
  leadId: string;
  status: "sent" | "skipped" | "failed";
  reason: string;
  marked: boolean;
};

export type NotifyWindow = {
  lookbackHours: number;
  sinceIso: string | null;
};

export type DeliveryPlan =
  | {
      transport: "resend";
      apiKey: string;
      recipients: string[];
      from: string;
      deskUrl: string;
    }
  | {
      transport: "gmail";
      user: string;
      pass: string;
      recipients: string[];
      from: string;
      deskUrl: string;
    };

type ClaimState = {
  state: "pending" | "sent";
  token: string;
  at: number;
};

export type NotifyDeps = {
  env: NotifyEnv;
  now: () => Date;
  isDemo: () => boolean;
  createToken: () => string;
  listUnnotified: (window: NotifyWindow) => Promise<NotifyLead[]>;
  getLead: (id: string) => Promise<NotifyLead | null>;
  claim: (id: string, claim: string) => Promise<NotifyLead>;
  release: (id: string, expectedClaim: string) => Promise<void>;
  markNotified: (id: string, iso: string, expectedClaim: string) => Promise<void>;
  send: (message: LeadEmail) => Promise<void>;
  logError: (message: string) => void;
  logInfo: (message: string) => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

export function notificationRecipients(raw: string | undefined | null): string[] {
  const source = raw == null || raw.trim() === "" ? DEFAULT_NOTIFY_EMAIL : raw;
  const seen = new Set<string>();
  const recipients: string[] = [];
  for (const part of source.split(/[,;\s]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || !EMAIL.test(email) || seen.has(email)) continue;
    seen.add(email);
    recipients.push(email);
    if (recipients.length >= MAX_RECIPIENTS) break;
  }
  return recipients;
}

export function leadCentreUrl(raw: string | undefined | null): string {
  const candidate = raw?.trim() || DEFAULT_LEAD_CENTRE_URL;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return DEFAULT_LEAD_CENTRE_URL;
    return url.toString().replace(/\/$/, "");
  } catch {
    return DEFAULT_LEAD_CENTRE_URL;
  }
}

export function normalizeFrom(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const wrapped = /^(.*)<([^>]+)>$/.exec(trimmed);
  const address = (wrapped ? wrapped[2] : trimmed).trim();
  if (!EMAIL.test(address)) return null;
  if (!wrapped) return address;
  const name = wrapped[1].trim().replace(/^"|"$/g, "").trim();
  return name ? `${name} <${address}>` : address;
}

export function deliveryPlan(env: NotifyEnv): DeliveryPlan | { error: string } {
  if (env.LEAD_NOTIFY_DISABLE === "true") {
    return { error: "Lead notification delivery is disabled (LEAD_NOTIFY_DISABLE=true)." };
  }
  const recipients = notificationRecipients(env.NEW_LEAD_NOTIFY_EMAILS);
  if (recipients.length === 0) {
    return { error: "NEW_LEAD_NOTIFY_EMAILS has no valid email addresses." };
  }
  const deskUrl = leadCentreUrl(env.LEAD_CENTRE_URL);
  const fromRaw = env.LEAD_NOTIFY_FROM?.trim() ?? "";
  const gmailUser = env.GMAIL_USER?.trim() ?? "";
  const gmailPass = (env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, "");
  if (env.RESEND_API_KEY?.trim()) {
    const from = normalizeFrom(fromRaw);
    if (!from) {
      return { error: "Set LEAD_NOTIFY_FROM to a verified sender address before using Resend." };
    }
    return { transport: "resend", apiKey: env.RESEND_API_KEY.trim(), recipients, from, deskUrl };
  }
  if (gmailUser && gmailPass) {
    const from = normalizeFrom(fromRaw || `Loyalist Lead Centre <${gmailUser}>`);
    if (!from) return { error: "LEAD_NOTIFY_FROM or GMAIL_USER is not a valid email address." };
    return { transport: "gmail", user: gmailUser, pass: gmailPass, recipients, from, deskUrl };
  }
  return {
    error:
      "New lead email is not configured. Set RESEND_API_KEY and LEAD_NOTIFY_FROM, or GMAIL_USER and GMAIL_APP_PASSWORD.",
  };
}

export function sourcePlatformLabel(lead: Pick<NotifyLead, "source" | "platform" | "platformName">): string {
  const source = oneLine(lead.source);
  const platform = oneLine(platformLabel(lead.platformName || lead.platform));
  if (source && platform && source.toLowerCase() !== platform.toLowerCase()) return `${source} / ${platform}`;
  return source || platform;
}

export function campaignAdLabel(lead: Pick<NotifyLead, "campaignName" | "adName" | "adSetName">): string {
  const campaign = oneLine(lead.campaignName);
  const ad = oneLine(lead.adName);
  const set = oneLine(lead.adSetName);
  const main = [campaign, ad].filter(Boolean).join(" / ");
  if (main && set && set !== ad && set !== campaign) return `${main} · ${set}`;
  return main || set;
}

export function projectDetails(lead: Pick<NotifyLead, "clientComments" | "notes">): string {
  const comments = lead.clientComments.trim();
  const notes = lead.notes.trim();
  const combined = comments && notes && comments !== notes ? `${comments}\n\n${notes}` : comments || notes;
  if (combined.length <= MAX_DETAILS) return combined;
  return `${combined.slice(0, MAX_DETAILS - 1)}…`;
}

export function leadSubject(lead: NotifyLead): string {
  const name = oneLine(lead.name) || "Unknown";
  const source = sourcePlatformLabel(lead) || "Unknown source";
  const subject = `New Lead: ${name} (${source})`;
  return subject.length > 180 ? `${subject.slice(0, 177)}...` : subject;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function show(value: string): string {
  const trimmed = value.trim();
  return trimmed || BLANK;
}

function leadUrl(deskUrl: string, id: string): string {
  return isRecordId(id) ? `${deskUrl}/leads/${id}` : deskUrl;
}

export function buildLeadEmail(
  lead: NotifyLead,
  options: { to: string[]; from: string; deskUrl: string },
): LeadEmail {
  const subject = leadSubject(lead);
  const details = projectDetails(lead);
  const rows: [string, string][] = [
    ["Lead Name", oneLine(lead.name)],
    ["Phone", oneLine(lead.phone)],
    ["Email", oneLine(lead.email)],
    ["Location", oneLine(lead.location)],
    ["Source / Platform", sourcePlatformLabel(lead)],
    ["Campaign / Ad Name", campaignAdLabel(lead)],
    ["Form Name", oneLine(lead.formName)],
    ["Notes / Project Details", details],
  ];
  const recordUrl = leadUrl(options.deskUrl, lead.id);
  const text = [
    "New lead",
    "",
    ...rows.map(([label, value]) => `${label}: ${show(value)}`),
    "",
    `Open Lead Centre: ${options.deskUrl}`,
    `Open this lead: ${recordUrl}`,
  ].join("\n");

  const htmlRows = rows
    .map(([label, value]) => {
      const shown = show(value);
      const cell =
        label === "Notes / Project Details"
          ? escapeHtml(shown).replace(/\n/g, "<br>")
          : escapeHtml(shown);
      return `<tr><td style="padding:8px 12px 8px 0;color:#5c5854;font-size:13px;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td><td style="padding:8px 0;color:#141414;font-size:15px;vertical-align:top;">${cell}</td></tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#f3f0eb;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4ddd4;">
    <tr><td style="padding:20px 24px;background:#2b5672;color:#ffffff;font-size:18px;font-weight:700;">New lead</td></tr>
    <tr><td style="padding:8px 24px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${htmlRows}</table>
    </td></tr>
    <tr><td style="padding:8px 24px 24px;">
      <a href="${escapeHtml(options.deskUrl)}" style="display:inline-block;background:#2b5672;color:#ffffff;text-decoration:none;padding:12px 18px;font-size:15px;font-weight:700;">Open Lead Centre</a>
      <p style="margin:16px 0 0;font-size:13px;"><a href="${escapeHtml(recordUrl)}" style="color:#2b5672;">Open this lead</a></p>
    </td></tr>
  </table>
</body>
</html>`;

  return { to: options.to, from: options.from, subject, html, text };
}

export function secretsMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function providedNotifySecret(request: Request): string {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization);
  if (bearer?.[1]) return bearer[1].trim();
  return request.headers.get("x-lead-notify-secret")?.trim() ?? "";
}

export function authorizeNotifyRequest(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  return secretsMatch(providedNotifySecret(request), secret);
}

export function parseLookbackHours(raw: string | undefined): number {
  if (!raw?.trim()) return DEFAULT_LOOKBACK_HOURS;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_LOOKBACK_HOURS;
  return Math.min(MAX_LOOKBACK_HOURS, Math.floor(value));
}

export function parseNotifySince(raw: string | undefined): { ok: true; iso: string } | { ok: false } {
  const source = raw?.trim() || DEFAULT_NOTIFY_SINCE;
  const ms = Date.parse(source);
  if (Number.isNaN(ms)) return { ok: false };
  return { ok: true, iso: new Date(ms).toISOString() };
}

export function notifyWindow(env: NotifyEnv, sinceIso: string): NotifyWindow {
  return { lookbackHours: parseLookbackHours(env.NEW_LEAD_NOTIFY_LOOKBACK_HOURS), sinceIso };
}

export function isInsideNotifyWindow(lead: NotifyLead, window: NotifyWindow, now: Date): boolean {
  if (!lead.createdTime) return false;
  const created = Date.parse(lead.createdTime);
  if (Number.isNaN(created)) return false;
  if (window.sinceIso) {
    const since = Date.parse(window.sinceIso);
    if (!Number.isNaN(since) && created < since) return false;
  }
  return created >= now.getTime() - window.lookbackHours * 3_600_000;
}

export function unnotifiedLeadsFormula(lookbackHours: number, sinceIso: string | null): string {
  const hours = Math.min(MAX_LOOKBACK_HOURS, Math.max(1, Math.floor(lookbackHours)));
  const parts = [
    `{${NOTIFICATION_SENT_AT_FIELD}} = BLANK()`,
    `IS_AFTER(CREATED_TIME(), DATEADD(NOW(), -${hours}, 'hours'))`,
  ];
  if (sinceIso) {
    if (!ISO_UTC.test(sinceIso)) throw new Error("NEW_LEAD_NOTIFY_SINCE could not be used in the lead query.");
    parts.push(`IS_AFTER(CREATED_TIME(), '${sinceIso}')`);
  }
  return `AND(${parts.join(", ")})`;
}

export function parseClaim(value: string | null): ClaimState | null {
  if (!value) return null;
  const match = CLAIM_VALUE.exec(value.trim());
  if (!match) return null;
  const at = Date.parse(match[3]);
  if (Number.isNaN(at)) return null;
  return { state: match[1] === "sent" ? "sent" : "pending", token: match[2], at };
}

export function formatClaim(state: "pending" | "sent", token: string, iso: string): string {
  return `${state}:${token}:${iso}`;
}

export function leadIdsFromWebhookBody(body: unknown): { ids: string[] } | { error: string } {
  if (!isRecord(body)) return { error: "Send a JSON object with a Leads record id." };
  const raw: unknown[] = [];
  if (typeof body.recordId === "string") raw.push(body.recordId);
  if (typeof body.id === "string") raw.push(body.id);
  if (isRecord(body.record) && typeof body.record.id === "string") raw.push(body.record.id);
  if (Array.isArray(body.recordIds)) raw.push(...body.recordIds);
  if (Array.isArray(body.records)) {
    for (const item of body.records) {
      if (typeof item === "string") raw.push(item);
      else if (isRecord(item) && typeof item.id === "string") raw.push(item.id);
    }
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!isRecordId(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  if (ids.length === 0) return { error: "Send a Leads record id." };
  if (ids.length > 20) return { error: "Send at most 20 lead ids." };
  return { ids };
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 300);
  return "Unknown error";
}

function result(leadId: string, status: NotifyResult["status"], reason: string, marked: boolean): NotifyResult {
  return { leadId, status, reason, marked };
}

async function finishMark(
  leadId: string,
  iso: string,
  expectedClaim: string,
  deps: NotifyDeps,
  emailed: boolean,
): Promise<NotifyResult> {
  try {
    await deps.markNotified(leadId, iso, expectedClaim);
    deps.logInfo(
      emailed
        ? `[new-lead-notify] Emailed lead ${leadId}.`
        : `[new-lead-notify] Saved Notification Sent At for lead ${leadId} without sending again.`,
    );
    return result(leadId, "sent", "sent", true);
  } catch (error) {
    deps.logError(
      `[new-lead-notify] Email for lead ${leadId} was already sent, but Notification Sent At was not saved. A retry will record it without sending another email. ${errorText(error)}`,
    );
    return result(leadId, "sent", "mark-failed", false);
  }
}

export async function notifyOne(
  lead: NotifyLead,
  mode: "poll" | "explicit",
  window: NotifyWindow,
  plan: DeliveryPlan,
  deps: NotifyDeps,
): Promise<NotifyResult> {
  if (lead.notificationSentAt) return result(lead.id, "skipped", "already-notified", true);

  const now = deps.now();
  const existing = parseClaim(lead.notificationClaim);
  if (existing?.state === "sent" && lead.notificationClaim) {
    return finishMark(lead.id, new Date(existing.at).toISOString(), lead.notificationClaim, deps, false);
  }
  if (existing?.state === "pending" && now.getTime() - existing.at < CLAIM_TTL_MS) {
    return result(lead.id, "skipped", "in-progress", false);
  }
  if (mode === "poll" && !isInsideNotifyWindow(lead, window, now)) {
    return result(lead.id, "skipped", "outside-window", false);
  }

  const token = deps.createToken();
  const iso = now.toISOString();
  const pending = formatClaim("pending", token, iso);
  let claimed: NotifyLead;
  try {
    claimed = await deps.claim(lead.id, pending);
  } catch (error) {
    deps.logError(`[new-lead-notify] Could not claim lead ${lead.id}. ${errorText(error)}`);
    return result(lead.id, "failed", "claim-failed", false);
  }
  if (claimed.notificationSentAt) return result(lead.id, "skipped", "already-notified", true);
  if (claimed.notificationClaim !== pending) return result(lead.id, "skipped", "in-progress", false);

  try {
    await deps.send(buildLeadEmail(claimed, { to: plan.recipients, from: plan.from, deskUrl: plan.deskUrl }));
  } catch (error) {
    deps.logError(`[new-lead-notify] Email failed for lead ${lead.id}. ${errorText(error)}`);
    try {
      await deps.release(lead.id, pending);
    } catch (releaseError) {
      deps.logError(
        `[new-lead-notify] Email failed for lead ${lead.id} and the claim could not be cleared. ${errorText(releaseError)}`,
      );
    }
    return result(lead.id, "failed", "send-failed", false);
  }

  const sentClaim = formatClaim("sent", token, iso);
  try {
    await deps.claim(lead.id, sentClaim);
  } catch (error) {
    deps.logError(
      `[new-lead-notify] Email sent for lead ${lead.id} but the sent claim was not saved. A retry may send a duplicate. ${errorText(error)}`,
    );
    return result(lead.id, "sent", "mark-failed", false);
  }
  return finishMark(lead.id, iso, sentClaim, deps, true);
}

/** Emails the new lead after a successful create. A notify failure is logged and the original response is returned. */
export async function afterLeadCreated(response: Response, notify: (id: string) => Promise<void>): Promise<Response> {
  if (!response.ok) return response;
  let id = "";
  try {
    const body: unknown = await response.clone().json();
    if (isRecord(body) && typeof body.id === "string") id = body.id.trim();
  } catch {
    return response;
  }
  if (!isRecordId(id)) return response;
  try {
    await notify(id);
  } catch (error) {
    console.error(`[new-lead-notify] Created lead ${id} was not emailed. ${errorText(error)}`);
  }
  return response;
}

function responseStatus(results: NotifyResult[]): number {
  if (results.some((item) => item.reason === "send-failed" || item.reason === "claim-failed" || item.reason === "lookup-failed")) {
    return 502;
  }
  if (results.length > 0 && results.every((item) => item.reason === "not-found")) return 404;
  return 200;
}

export async function handleNewLeadNotify(request: Request, deps: NotifyDeps): Promise<Response> {
  if (!authorizeNotifyRequest(request, deps.env.CRON_SECRET)) {
    deps.logError("[new-lead-notify] Rejected a request with a missing or incorrect CRON_SECRET.");
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (deps.isDemo()) {
    deps.logInfo("[new-lead-notify] Demo mode is on. No email was sent.");
    return Response.json({ ok: true, demo: true, results: [] });
  }
  if (request.method !== "GET" && request.method !== "POST") {
    return Response.json({ error: "Use GET or POST." }, { status: 405 });
  }

  const plan = deliveryPlan(deps.env);
  if ("error" in plan) {
    deps.logError(`[new-lead-notify] ${plan.error}`);
    return Response.json({ error: plan.error }, { status: 503 });
  }

  const since = parseNotifySince(deps.env.NEW_LEAD_NOTIFY_SINCE);
  if (!since.ok) {
    deps.logError("[new-lead-notify] NEW_LEAD_NOTIFY_SINCE is not a valid time. No emails were sent.");
    return Response.json({ error: "NEW_LEAD_NOTIFY_SINCE is not a valid time." }, { status: 500 });
  }
  const window = notifyWindow(deps.env, since.iso);
  const mode = request.method === "GET" ? "poll" : "explicit";
  const leads: NotifyLead[] = [];
  const results: NotifyResult[] = [];

  if (mode === "poll") {
    try {
      const listed = await deps.listUnnotified(window);
      for (const lead of listed) leads.push(lead);
    } catch (error) {
      deps.logError(`[new-lead-notify] Could not list new leads. ${errorText(error)}`);
      return Response.json({ error: "Could not list new leads." }, { status: 502 });
    }
  } else {
    const body = await request.json().catch(() => null);
    const parsed = leadIdsFromWebhookBody(body);
    if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
    for (const id of parsed.ids) {
      try {
        const lead = await deps.getLead(id);
        if (!lead) results.push(result(id, "failed", "not-found", false));
        else leads.push(lead);
      } catch (error) {
        deps.logError(`[new-lead-notify] Could not load lead ${id}. ${errorText(error)}`);
        results.push(result(id, "failed", "lookup-failed", false));
      }
    }
  }

  for (const lead of leads) {
    try {
      results.push(await notifyOne(lead, mode, window, plan, deps));
    } catch (error) {
      deps.logError(`[new-lead-notify] Notification failed for lead ${lead.id}. ${errorText(error)}`);
      results.push(result(lead.id, "failed", "send-failed", false));
    }
  }

  const status = responseStatus(results);
  return Response.json({ ok: status === 200, mode, results }, { status });
}
