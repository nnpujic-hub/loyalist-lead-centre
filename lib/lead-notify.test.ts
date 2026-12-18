import assert from "node:assert/strict";
import test from "node:test";

import { isPublicPath } from "@/lib/public-paths";
import {
  afterLeadCreated,
  DEFAULT_LEAD_CENTRE_URL,
  DEFAULT_NOTIFY_EMAIL,
  DEFAULT_NOTIFY_SINCE,
  authorizeNotifyRequest,
  buildLeadEmail,
  campaignAdLabel,
  deliveryPlan,
  formatClaim,
  handleNewLeadNotify,
  isInsideNotifyWindow,
  leadIdsFromWebhookBody,
  leadSubject,
  notificationRecipients,
  notifyOne,
  parseClaim,
  parseNotifySince,
  secretsMatch,
  sourcePlatformLabel,
  unnotifiedLeadsFormula,
  type LeadEmail,
  type NotifyDeps,
  type NotifyLead,
  type NotifyWindow,
} from "@/lib/lead-notify";
import { deliverLeadEmail, performDelivery, resendRequest } from "@/lib/lead-notify-mail";

const NOW = new Date("2026-12-18T15:00:00.000Z");
const WINDOW: NotifyWindow = { lookbackHours: 36, sinceIso: DEFAULT_NOTIFY_SINCE };

function lead(partial: Partial<NotifyLead> = {}): NotifyLead {
  return {
    id: "recNotifyLead0001",
    createdTime: "2026-12-18T14:00:00.000Z",
    name: "Priya Nandakumar",
    phone: "613-555-0100",
    email: "priya@example.com",
    location: "K0K 1A0",
    source: "Meta",
    platform: "fb",
    platformName: "",
    campaignName: "Spring Sheds",
    adName: "12x20 Special",
    adSetName: "Belleville",
    formName: "Custom Home Quote",
    clientComments: "Looking for a 12x20 workshop near Belleville.",
    notes: "Call after 5.",
    notificationSentAt: null,
    notificationClaim: null,
    ...partial,
  };
}

function configuredEnv(extra: Record<string, string | undefined> = {}) {
  return {
    CRON_SECRET: "test-secret-value",
    RESEND_API_KEY: "re_test_key",
    LEAD_NOTIFY_FROM: "Lead Centre <leads@example.com>",
    NEW_LEAD_NOTIFY_EMAILS: "notify-test@example.com",
    ...extra,
  };
}

function harness(leads: NotifyLead[], env: Record<string, string | undefined> = configuredEnv()) {
  const rows = new Map(leads.map((item) => [item.id, { ...item }]));
  const sent: LeadEmail[] = [];
  const errors: string[] = [];
  let tokens = 0;
  let sendError: Error | null = null;
  let markError: Error | null = null;
  const deps: NotifyDeps = {
    env,
    now: () => NOW,
    isDemo: () => env.DEMO_MODE === "true",
    createToken: () => `token-${String(++tokens).padStart(4, "0")}`,
    listUnnotified: async () => [...rows.values()].map((item) => ({ ...item })),
    getLead: async (id) => {
      const row = rows.get(id);
      return row ? { ...row } : null;
    },
    claim: async (id, claim) => {
      const row = rows.get(id);
      if (!row) throw new Error("missing lead");
      row.notificationClaim = claim;
      return { ...row };
    },
    release: async (id, expectedClaim) => {
      const row = rows.get(id);
      if (!row || row.notificationClaim !== expectedClaim || row.notificationSentAt) return;
      row.notificationClaim = null;
    },
    markNotified: async (id, iso, expectedClaim) => {
      if (markError) throw markError;
      const row = rows.get(id);
      if (!row) throw new Error("missing lead");
      if (row.notificationSentAt) return;
      if (row.notificationClaim !== expectedClaim) throw new Error("claim changed");
      row.notificationSentAt = iso;
      row.notificationClaim = null;
    },
    send: async (message) => {
      if (sendError) throw sendError;
      sent.push(message);
    },
    logError: (message) => errors.push(message),
    logInfo: () => undefined,
  };
  return {
    deps,
    rows,
    sent,
    errors,
    failSend(error: Error) {
      sendError = error;
    },
    failMark(error: Error) {
      markError = error;
    },
  };
}

function request(method: string, secret?: string, body?: unknown, header: "bearer" | "custom" = "bearer") {
  const headers = new Headers({ "content-type": "application/json" });
  if (secret && header === "bearer") headers.set("authorization", `Bearer ${secret}`);
  if (secret && header === "custom") headers.set("x-lead-notify-secret", secret);
  return new Request("https://loyalist-lead-centre.vercel.app/api/webhooks/new-lead-notify", {
    method,
    headers,
    body: method === "GET" || body === undefined ? undefined : JSON.stringify(body),
  });
}

test("notification recipients default to Bob and can be extended", () => {
  assert.deepEqual(notificationRecipients(undefined), [DEFAULT_NOTIFY_EMAIL]);
  assert.deepEqual(notificationRecipients(null), [DEFAULT_NOTIFY_EMAIL]);
  assert.deepEqual(notificationRecipients("   "), [DEFAULT_NOTIFY_EMAIL]);
  assert.deepEqual(notificationRecipients("Bob@RuralBuildingSolutions.ca, notify-test@example.com; notify-test@example.com"), [
    DEFAULT_NOTIFY_EMAIL,
    "notify-test@example.com",
  ]);
  assert.deepEqual(notificationRecipients("not-an-email, also-bad"), []);
  const many = Array.from({ length: 12 }, (_, index) => `person${index}@example.com`).join(",");
  assert.equal(notificationRecipients(many).length, 10);
});

test("delivery plan chooses Resend, then Gmail, and refuses a broken recipient list", () => {
  const resend = deliveryPlan(configuredEnv());
  assert.equal("error" in resend, false);
  if ("error" in resend) return;
  assert.equal(resend.transport, "resend");
  assert.deepEqual(resend.recipients, ["notify-test@example.com"]);

  const gmail = deliveryPlan({
    GMAIL_USER: "desk@example.com",
    GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
  });
  assert.equal("error" in gmail, false);
  if ("error" in gmail || gmail.transport !== "gmail") return;
  assert.equal(gmail.user, "desk@example.com");
  assert.equal(gmail.pass, "abcdefghijklmnop");
  assert.equal(gmail.from, "Loyalist Lead Centre <desk@example.com>");
  assert.deepEqual(gmail.recipients, [DEFAULT_NOTIFY_EMAIL]);

  const both = deliveryPlan(configuredEnv({ GMAIL_USER: "desk@example.com", GMAIL_APP_PASSWORD: "secret" }));
  assert.equal("error" in both, false);
  if (!("error" in both)) assert.equal(both.transport, "resend");

  const missingFrom = deliveryPlan({ RESEND_API_KEY: "re_test" });
  const unconfigured = deliveryPlan({});
  const disabled = deliveryPlan({ LEAD_NOTIFY_DISABLE: "true", RESEND_API_KEY: "re_test" });
  const invalidRecipients = deliveryPlan({
    NEW_LEAD_NOTIFY_EMAILS: "nope",
    RESEND_API_KEY: "re_test",
    LEAD_NOTIFY_FROM: "leads@example.com",
  });
  assert.equal("error" in missingFrom && /LEAD_NOTIFY_FROM/.test(missingFrom.error), true);
  assert.equal("error" in unconfigured && /not configured/.test(unconfigured.error), true);
  assert.equal("error" in disabled && /disabled/.test(disabled.error), true);
  assert.equal("error" in invalidRecipients && /no valid/.test(invalidRecipients.error), true);
});

test("new lead email is scannable in text and HTML", () => {
  const sample = lead({ name: "Priya <script>alert(1)</script>", clientComments: "Size <b>12x20</b>\nNear the bush" });
  const message = buildLeadEmail(sample, {
    to: ["notify-test@example.com"],
    from: "Lead Centre <leads@example.com>",
    deskUrl: DEFAULT_LEAD_CENTRE_URL,
  });
  assert.equal(message.subject, 'New Lead: Priya <script>alert(1)</script> (Meta / Facebook)');
  assert.equal(message.subject.includes("\n"), false);
  assert.equal(sourcePlatformLabel(sample), "Meta / Facebook");
  assert.equal(campaignAdLabel(sample), "Spring Sheds / 12x20 Special · Belleville");
  for (const piece of [
    "Priya <script>alert(1)</script>",
    "613-555-0100",
    "priya@example.com",
    "K0K 1A0",
    "Meta / Facebook",
    "Spring Sheds / 12x20 Special · Belleville",
    "Custom Home Quote",
    "Size <b>12x20</b>",
    "Call after 5.",
    DEFAULT_LEAD_CENTRE_URL,
    `${DEFAULT_LEAD_CENTRE_URL}/leads/recNotifyLead0001`,
  ]) {
    assert.equal(message.text.includes(piece), true, piece);
    assert.equal(message.html.includes(piece) || piece.includes("<"), true, piece);
  }
  assert.equal(message.html.includes("<script>"), false);
  assert.equal(message.html.includes("&lt;script&gt;"), true);
  assert.equal(message.html.includes("&lt;b&gt;"), true);
  assert.match(message.html, /href="https:\/\/loyalist-lead-centre\.vercel\.app"/);
  assert.match(message.html, /Open Lead Centre/);

  const blank = lead({
    name: "",
    phone: "",
    email: "",
    location: "",
    source: "",
    platform: "",
    platformName: "",
    campaignName: "",
    adName: "",
    adSetName: "",
    formName: "",
    clientComments: "",
    notes: "",
  });
  const empty = buildLeadEmail(blank, { to: ["notify-test@example.com"], from: "leads@example.com", deskUrl: DEFAULT_LEAD_CENTRE_URL });
  assert.equal(leadSubject(blank), "New Lead: Unknown (Unknown source)");
  assert.equal(empty.text.includes("Phone: —"), true);
  assert.equal(empty.text.includes("Notes / Project Details: —"), true);
});

test("subject stays on one line and lead centre URL falls back when invalid", () => {
  const injected = buildLeadEmail(lead({ name: "Jane\r\nBcc: bob@example.com" }), {
    to: ["notify-test@example.com"],
    from: "leads@example.com",
    deskUrl: DEFAULT_LEAD_CENTRE_URL,
  });
  assert.equal(injected.subject.includes("\n"), false);
  assert.equal(injected.subject.includes("\r"), false);
  const bad = deliveryPlan(configuredEnv({ LEAD_CENTRE_URL: "javascript:alert(1)" }));
  if ("error" in bad) assert.fail("plan should be valid");
  assert.equal(bad.deskUrl, DEFAULT_LEAD_CENTRE_URL);
});

test("notify secret comparison and the public webhook path", () => {
  assert.equal(secretsMatch("a", "b"), false);
  assert.equal(secretsMatch("", "secret"), false);
  assert.equal(secretsMatch("secret", "secret"), true);
  const ok = request("POST", "test-secret-value", { recordId: "recNotifyLead0001" });
  assert.equal(authorizeNotifyRequest(ok, "test-secret-value"), true);
  assert.equal(authorizeNotifyRequest(request("POST", "nope", {}), "test-secret-value"), false);
  assert.equal(authorizeNotifyRequest(request("GET"), "test-secret-value"), false);
  assert.equal(authorizeNotifyRequest(ok, undefined), false);
  const custom = request("POST", "test-secret-value", { recordId: "recNotifyLead0001" }, "custom");
  assert.equal(authorizeNotifyRequest(custom, "test-secret-value"), true);
  assert.equal(isPublicPath("/api/webhooks/new-lead-notify"), true);
  assert.equal(isPublicPath("/api/webhooks/jotform"), true);
  assert.equal(isPublicPath("/api/webhooks/new-lead-notify/extra"), false);
  assert.equal(isPublicPath("/api/leads"), false);
  assert.equal(isPublicPath("/login"), true);
});

test("webhook body accepts a Leads record id and rejects junk", () => {
  assert.deepEqual(leadIdsFromWebhookBody({ recordId: "recNotifyLead0001" }), { ids: ["recNotifyLead0001"] });
  assert.deepEqual(leadIdsFromWebhookBody({ id: " recNotifyLead0001 " }), { ids: ["recNotifyLead0001"] });
  assert.deepEqual(leadIdsFromWebhookBody({ record: { id: "recNotifyLead0001" } }), { ids: ["recNotifyLead0001"] });
  assert.deepEqual(leadIdsFromWebhookBody({ recordId: "recNotifyLead0001", id: "recNotifyLead0001" }), { ids: ["recNotifyLead0001"] });
  assert.deepEqual(leadIdsFromWebhookBody({ records: [{ id: "recNotifyLead0001" }, "recNotifyLead0002"] }), {
    ids: ["recNotifyLead0001", "recNotifyLead0002"],
  });
  assert.equal("error" in leadIdsFromWebhookBody({ recordId: "not-a-record" }), true);
  assert.equal("error" in leadIdsFromWebhookBody(null), true);
  const tooMany = { recordIds: Array.from({ length: 21 }, (_, index) => `recNotifyLead${String(index).padStart(4, "0")}`) };
  assert.equal("error" in leadIdsFromWebhookBody(tooMany), true);
});

test("poll formula and notify window skip the existing pipeline", () => {
  assert.equal(
    unnotifiedLeadsFormula(36, "2026-12-18T00:00:00.000Z"),
    "AND({Notification Sent At} = BLANK(), IS_AFTER(CREATED_TIME(), DATEADD(NOW(), -36, 'hours')), IS_AFTER(CREATED_TIME(), '2026-12-18T00:00:00.000Z'))",
  );
  assert.equal(unnotifiedLeadsFormula(999, null).includes("DATEADD(NOW(), -168, 'hours')"), true);
  assert.throws(() => unnotifiedLeadsFormula(36, "2026-12-18"), /NEW_LEAD_NOTIFY_SINCE/);
  const since = parseNotifySince(undefined);
  assert.equal(since.ok, true);
  if (since.ok) assert.equal(since.iso, DEFAULT_NOTIFY_SINCE);
  assert.equal(parseNotifySince("yesterday").ok, false);
  const recent = lead();
  const older = lead({ id: "recNotifyLead0002", createdTime: "2026-12-17T18:00:00.000Z" });
  assert.equal(isInsideNotifyWindow(recent, WINDOW, NOW), true);
  assert.equal(isInsideNotifyWindow(older, WINDOW, NOW), false);
});

test("claim tokens round-trip", () => {
  const value = formatClaim("pending", "token-0001", "2026-12-18T15:00:00.000Z");
  assert.deepEqual(parseClaim(value), { state: "pending", token: "token-0001", at: Date.parse("2026-12-18T15:00:00.000Z") });
  assert.equal(parseClaim("nope"), null);
});

test("unauthorized, demo, and unconfigured requests do not send", async () => {
  const box = harness([lead()]);
  const denied = await handleNewLeadNotify(request("GET"), box.deps);
  assert.equal(denied.status, 401);
  assert.equal(box.sent.length, 0);

  const demo = harness([lead()], configuredEnv({ DEMO_MODE: "true" }));
  const demoResponse = await handleNewLeadNotify(request("GET", "test-secret-value"), demo.deps);
  assert.equal(demoResponse.status, 200);
  assert.equal(((await demoResponse.json()) as { demo?: boolean }).demo, true);
  assert.equal(demo.sent.length, 0);

  const bare = harness([lead()], { CRON_SECRET: "test-secret-value" });
  const missing = await handleNewLeadNotify(request("GET", "test-secret-value"), bare.deps);
  assert.equal(missing.status, 503);
  assert.equal(bare.sent.length, 0);
  assert.match(bare.errors.join("\n"), /not configured/);
});

test("poll emails a new lead once and a second pass does not send again", async () => {
  const box = harness([lead()]);
  const first = await handleNewLeadNotify(request("GET", "test-secret-value"), box.deps);
  assert.equal(first.status, 200);
  const firstBody = (await first.json()) as { results: { status: string; reason: string; marked: boolean }[] };
  assert.equal(firstBody.results[0]?.status, "sent");
  assert.equal(firstBody.results[0]?.marked, true);
  assert.equal(box.sent.length, 1);
  assert.equal(box.sent[0]?.subject, "New Lead: Priya Nandakumar (Meta / Facebook)");
  assert.deepEqual(box.sent[0]?.to, ["notify-test@example.com"]);
  assert.equal(box.rows.get("recNotifyLead0001")?.notificationSentAt, NOW.toISOString());
  assert.equal(box.rows.get("recNotifyLead0001")?.notificationClaim, null);

  const second = await handleNewLeadNotify(request("GET", "test-secret-value"), box.deps);
  assert.equal(second.status, 200);
  const secondBody = (await second.json()) as { results: { reason: string }[] };
  assert.equal(secondBody.results[0]?.reason, "already-notified");
  assert.equal(box.sent.length, 1);
});

test("explicit webhook notifies an older lead and stays idempotent", async () => {
  const older = lead({ createdTime: "2026-11-01T00:00:00.000Z" });
  const box = harness([older]);
  const poll = await handleNewLeadNotify(request("GET", "test-secret-value"), box.deps);
  const polled = (await poll.json()) as { results: { reason: string }[] };
  assert.equal(polled.results[0]?.reason, "outside-window");
  assert.equal(box.sent.length, 0);

  const posted = await handleNewLeadNotify(request("POST", "test-secret-value", { record: { id: "recNotifyLead0001" } }), box.deps);
  assert.equal(posted.status, 200);
  assert.equal(box.sent.length, 1);
  const again = await handleNewLeadNotify(request("POST", "test-secret-value", { recordId: "recNotifyLead0001" }), box.deps);
  assert.equal(again.status, 200);
  assert.equal(box.sent.length, 1);
});

test("a lost claim, an in-progress claim, and a send failure do not double-email", async () => {
  const racing = harness([lead()]);
  racing.deps.claim = async (id, claim) => {
    const row = racing.rows.get(id);
    if (!row) throw new Error("missing lead");
    if (claim.startsWith("pending:")) {
      row.notificationClaim = "pending:other-win1:2026-12-18T15:00:00.000Z";
      return { ...row };
    }
    row.notificationClaim = claim;
    return { ...row };
  };
  const lost = await notifyOne(lead(), "explicit", WINDOW, deliveryPlan(configuredEnv()) as Exclude<ReturnType<typeof deliveryPlan>, { error: string }>, racing.deps);
  assert.equal(lost.reason, "in-progress");
  assert.equal(racing.sent.length, 0);

  const fresh = lead({ notificationClaim: formatClaim("pending", "token-9999", "2026-12-18T14:55:00.000Z") });
  const busy = harness([fresh]);
  const skipped = await notifyOne(fresh, "explicit", WINDOW, deliveryPlan(configuredEnv()) as Exclude<ReturnType<typeof deliveryPlan>, { error: string }>, busy.deps);
  assert.equal(skipped.reason, "in-progress");
  assert.equal(busy.sent.length, 0);

  const failing = harness([lead()]);
  failing.failSend(new Error("smtp down"));
  const response = await handleNewLeadNotify(request("POST", "test-secret-value", { recordId: "recNotifyLead0001" }), failing.deps);
  assert.equal(response.status, 502);
  assert.equal(failing.sent.length, 0);
  assert.equal(failing.rows.get("recNotifyLead0001")?.notificationClaim, null);
  assert.equal(failing.rows.get("recNotifyLead0001")?.notificationSentAt, null);
  assert.match(failing.errors.join("\n"), /Email failed for lead recNotifyLead0001/);
  assert.equal(failing.errors.join("\n").includes("test-secret-value"), false);

  failing.failSend(new Error("still down"));
  const plan = deliveryPlan(configuredEnv());
  if ("error" in plan) assert.fail("plan should be valid");
  const current = failing.rows.get("recNotifyLead0001");
  if (!current) assert.fail("lead missing");
  const retried = await notifyOne({ ...current }, "explicit", WINDOW, plan, failing.deps);
  assert.equal(retried.reason, "send-failed");
  assert.equal(failing.rows.get("recNotifyLead0001")?.notificationSentAt, null);
});

test("a failed stamp is retried without sending a second email", async () => {
  const box = harness([lead()]);
  box.failMark(new Error("airtable down"));
  const plan = deliveryPlan(configuredEnv());
  if ("error" in plan) assert.fail("plan should be valid");
  const first = await notifyOne(lead(), "explicit", WINDOW, plan, box.deps);
  assert.equal(first.reason, "mark-failed");
  assert.equal(first.status, "sent");
  assert.equal(box.sent.length, 1);
  assert.match(box.errors.join("\n"), /Notification Sent At was not saved/);

  box.failMark(new Error("airtable down"));
  const held = box.rows.get("recNotifyLead0001");
  if (!held) assert.fail("lead missing");
  const second = await notifyOne({ ...held }, "explicit", WINDOW, plan, box.deps);
  assert.equal(second.reason, "mark-failed");
  assert.equal(box.sent.length, 1);

  box.deps.markNotified = async (id, iso, expectedClaim) => {
    const row = box.rows.get(id);
    if (!row) throw new Error("missing lead");
    if (row.notificationClaim !== expectedClaim) throw new Error("claim changed");
    row.notificationSentAt = iso;
    row.notificationClaim = null;
  };
  const current = box.rows.get("recNotifyLead0001");
  if (!current) assert.fail("lead missing");
  const third = await notifyOne({ ...current }, "explicit", WINDOW, plan, box.deps);
  assert.equal(third.reason, "sent");
  assert.equal(third.marked, true);
  assert.equal(box.sent.length, 1);
});

test("a created lead is emailed without failing the create response", async () => {
  const saved = Response.json({ id: "recNotifyLead0001" }, { status: 200 });
  let notified = "";
  const response = await afterLeadCreated(saved, async (id) => {
    notified = id;
  });
  const body = (await response.json()) as { id?: string };
  assert.equal(response.status, 200);
  assert.equal(body.id, "recNotifyLead0001");
  assert.equal(notified, "recNotifyLead0001");

  const failedSave = Response.json({ id: "recNotifyLead0001" }, { status: 200 });
  let calls = 0;
  const stillOk = await afterLeadCreated(failedSave, async () => {
    calls += 1;
    throw new Error("smtp down");
  });
  assert.equal(stillOk.status, 200);
  assert.equal(((await stillOk.json()) as { id?: string }).id, "recNotifyLead0001");
  assert.equal(calls, 1);

  let skipped = 0;
  await afterLeadCreated(Response.json({ ignored: true }, { status: 200 }), async () => {
    skipped += 1;
  });
  await afterLeadCreated(Response.json({ error: "nope" }, { status: 502 }), async () => {
    skipped += 1;
  });
  assert.equal(skipped, 0);
});

test("email transport never sends during tests", async () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const previousNodeEnv = mutableEnv.NODE_ENV;
  const previousDisable = process.env.LEAD_NOTIFY_DISABLE;
  mutableEnv.NODE_ENV = "test";
  let fetched = false;
  const message: LeadEmail = {
    to: ["notify-test@example.com"],
    from: "Lead Centre <leads@example.com>",
    subject: "New Lead: Test (Meta / Facebook)",
    html: "<p>Test</p>",
    text: "Test",
  };
  await assert.rejects(
    () => deliverLeadEmail(message, configuredEnv(), { fetch: async () => { fetched = true; return new Response("no"); } }),
    /Refusing to send/,
  );
  assert.equal(fetched, false);

  let created = false;
  const gmail = deliveryPlan({ GMAIL_USER: "desk@example.com", GMAIL_APP_PASSWORD: "abcdefghijklmnop" });
  if ("error" in gmail || gmail.transport !== "gmail") assert.fail("gmail plan missing");
  await assert.rejects(
    () => performDelivery({ ...gmail, recipients: [DEFAULT_NOTIFY_EMAIL] }, { ...message, to: [DEFAULT_NOTIFY_EMAIL] }, {
      createTransport: async () => {
        created = true;
        throw new Error("should not connect");
      },
    }),
    /bob@ruralbuildingsolutions\.ca/,
  );
  assert.equal(created, false);

  const requestParts = resendRequest(message, "re_test_key");
  assert.equal(requestParts.url, "https://api.resend.com/emails");
  const body = JSON.parse(String(requestParts.init.body)) as { to: string[]; subject: string; html: string; text: string };
  assert.deepEqual(body.to, ["notify-test@example.com"]);
  assert.equal(body.to.includes(DEFAULT_NOTIFY_EMAIL), false);
  assert.equal(body.subject, message.subject);
  assert.equal(body.html, message.html);
  assert.equal(body.text, message.text);
  const headers = new Headers(requestParts.init.headers);
  assert.equal(headers.get("authorization"), "Bearer re_test_key");

  let resendCalled = false;
  const resendPlan = deliveryPlan(configuredEnv());
  if ("error" in resendPlan) assert.fail("resend plan missing");
  await performDelivery(resendPlan, message, {
    fetch: async (url, init) => {
      resendCalled = true;
      assert.equal(String(url), "https://api.resend.com/emails");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer re_test_key");
      return new Response("{}", { status: 200 });
    },
  });
  assert.equal(resendCalled, true);

  await assert.rejects(
    () => performDelivery(resendPlan, message, { fetch: async () => new Response("nope", { status: 403 }) }),
    /Resend rejected/,
  );

  if (previousDisable === undefined) delete process.env.LEAD_NOTIFY_DISABLE;
  else process.env.LEAD_NOTIFY_DISABLE = previousDisable;
  if (previousNodeEnv === undefined) delete mutableEnv.NODE_ENV;
  else mutableEnv.NODE_ENV = previousNodeEnv;
});

test("a stale claim is taken over and a list failure does not send", async () => {
  const stale = lead({ notificationClaim: formatClaim("pending", "token-9999", "2026-12-18T14:00:00.000Z") });
  const box = harness([stale]);
  const plan = deliveryPlan(configuredEnv());
  if ("error" in plan) assert.fail("plan should be valid");
  const taken = await notifyOne(stale, "explicit", WINDOW, plan, box.deps);
  assert.equal(taken.reason, "sent");
  assert.equal(box.sent.length, 1);

  const listing = harness([lead()]);
  listing.deps.listUnnotified = async () => {
    throw new Error("airtable down");
  };
  const response = await handleNewLeadNotify(request("GET", "test-secret-value"), listing.deps);
  assert.equal(response.status, 502);
  assert.equal(listing.sent.length, 0);
  assert.match(listing.errors.join("\n"), /Could not list new leads/);
  assert.equal(listing.errors.join("\n").includes("test-secret-value"), false);
});

test("missing webhook lead and invalid since are reported without sending", async () => {
  const box = harness([]);
  const missing = await handleNewLeadNotify(request("POST", "test-secret-value", { recordId: "recNotifyLead0001" }), box.deps);
  assert.equal(missing.status, 404);
  assert.equal(box.sent.length, 0);

  const badSince = harness([lead()], configuredEnv({ NEW_LEAD_NOTIFY_SINCE: "not-a-time" }));
  let listed = false;
  badSince.deps.listUnnotified = async () => {
    listed = true;
    return [];
  };
  const response = await handleNewLeadNotify(request("GET", "test-secret-value"), badSince.deps);
  assert.equal(response.status, 500);
  assert.equal(listed, false);
  assert.equal(badSince.sent.length, 0);
  const badBody = await handleNewLeadNotify(request("POST", "test-secret-value", { hello: "nope" }), box.deps);
  assert.equal(badBody.status, 400);
});
