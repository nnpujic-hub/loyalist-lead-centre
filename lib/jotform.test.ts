import assert from "node:assert/strict";
import test from "node:test";

import { NextRequest } from "next/server";

import { POST } from "@/app/api/webhooks/jotform/route";
import { createAirtableRecord } from "@/lib/airtable";
import { parseStoredActivityLine } from "@/lib/activity-timeline";
import { googleCampaignName, RBS_QUOTE_FORM_ID, RBS_QUOTE_FORM_NAME } from "@/lib/jotform";
import { handleJotformWebhook, type JotformWebhookOptions } from "@/lib/jotform-webhook";
import { proxy } from "@/proxy";

const SECRET = "test-webhook-secret";
const WHEN = new Date("2026-12-18T15:00:00.000Z");
const RECORD_ID = "recWebhookQuote01";

type Captured = {
  fields: Record<string, string>;
  typecast: true;
};

function captureCreate(): { options: JotformWebhookOptions; captured: Captured[] } {
  const captured: Captured[] = [];
  return {
    captured,
    options: {
      secret: SECRET,
      now: WHEN,
      createRecord: async (payload) => {
        captured.push(payload);
        return { id: RECORD_ID };
      },
    },
  };
}

function googleRawRequest(): string {
  return JSON.stringify({
    q3_name: { first: "Casey", last: "Reid" },
    q4_email: "casey.reid@example.com",
    q5_phoneNumber: { full: "(613) 555-0199" },
    q6_address: {
      addr_line1: "12 County Rd 2",
      city: "Napanee",
      state: "Ontario",
      postal: "K7R 3K8",
      country: "Canada",
    },
    q18_typeOf: "Custom Build",
    q17_customBuilds: ["Pole Barn", "Work Shop"],
    q22_length22: "40",
    q23_width: "60",
    q24_peakHeight: "16",
    q25_wallHeight: "12",
    q13_provideMore: "Need a shop before spring.",
    q26_utm_source: "Google",
    q27_utm_medium: "cpc",
    q28_utm_campaign: "23669008507",
    q29_utm_adgroup: "18880000001",
    q30_utm_term: "pole%20barn%20kit",
    q31_gclid: "CjwKtest",
  });
}

test("Google Ads multipart rawRequest maps the RBS Search campaign and files a lead", async () => {
  const form = new FormData();
  form.set("formID", RBS_QUOTE_FORM_ID);
  form.set("submissionID", "6201455000000000001");
  form.set("rawRequest", googleRawRequest());
  const request = new Request(`https://lead.example/api/webhooks/jotform?token=${SECRET}`, {
    method: "POST",
    body: form,
  });
  const { options, captured } = captureCreate();
  const response = await handleJotformWebhook(request, options);
  const body = (await response.json()) as { id?: string; error?: string };

  assert.equal(response.status, 200);
  assert.equal(body.id, RECORD_ID);
  assert.equal(captured.length, 1);
  const fields = captured[0].fields;
  assert.equal(captured[0].typecast, true);
  assert.equal(fields.Name, "Casey Reid");
  assert.equal(fields.Email, "casey.reid@example.com");
  assert.equal(fields.Phone, "(613) 555-0199");
  assert.equal(fields["Postal Code"], "K7R 3K8");
  assert.equal(fields.Source, "Google Ads");
  assert.equal(fields.Platform, "Google Ads");
  assert.equal(fields["Lead Status"], "Unread");
  assert.equal(fields["Form Name"], RBS_QUOTE_FORM_NAME);
  assert.equal(fields["Campaign Name"], "RBS Search");
  assert.equal(fields["Ad Name"], "pole barn kit");
  assert.equal(fields["Ad Set Name"], "18880000001");
  assert.equal(fields["Client Comments"], "Need a shop before spring.");
  assert.match(fields.Notes, /Napanee, Ontario/);
  assert.match(fields.Notes, /Custom Build/);
  assert.match(fields.Notes, /Pole Barn, Work Shop/);
  assert.match(fields.Notes, /40 ft long, 60 ft wide, peak 16 ft, walls 12 ft/);
  assert.match(fields.Notes, /JotForm submission 6201455000000000001/);
  assert.equal(fields["Lead Created Time"], "Dec 18, 2026, 10:00 AM");
  assert.ok(parseStoredActivityLine(fields["Activity Log"]));
  assert.equal(fields["META Record ID"], undefined);
  assert.equal(fields["Meta Lead ID"], undefined);
});

test("organic website quote sets Website source and platform", async () => {
  const request = new Request("https://lead.example/api/webhooks/jotform", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-secret": SECRET,
    },
    body: JSON.stringify({
      formID: RBS_QUOTE_FORM_ID,
      submissionID: "6201455000000000002",
      formTitle: "Request a Quote",
      rawRequest: {
        q3_name: { first: "Riley", last: "Cho" },
        q4_email: "riley.cho@example.com",
        q5_phoneNumber: { full: "(613) 555-0101" },
        q6_address: { city: "Belleville", state: "Ontario", postal: "K8N 1A1", country: "Canada" },
        q18_typeOf: "DIY Kits",
        q15_diyKits: ["DIY Kit - 40' x 60'"],
        q13_provideMore: "Looking at a kit for next spring.",
      },
    }),
  });
  const { options, captured } = captureCreate();
  const response = await handleJotformWebhook(request, options);
  const body = (await response.json()) as { id?: string };

  assert.equal(response.status, 200);
  assert.equal(body.id, RECORD_ID);
  const fields = captured[0].fields;
  assert.equal(captured[0].typecast, true);
  assert.equal(fields.Name, "Riley Cho");
  assert.equal(fields.Source, "Website");
  assert.equal(fields.Platform, "Website");
  assert.equal(fields["Lead Status"], "Unread");
  assert.equal(fields["Form Name"], "Request a Quote");
  assert.equal(fields["Postal Code"], "K8N 1A1");
  assert.equal(fields["Client Comments"], "Looking at a kit for next spring.");
  assert.match(fields.Notes, /Belleville, Ontario/);
  assert.match(fields.Notes, /DIY Kit - 40' x 60'/);
  assert.equal(fields["Ad Name"], undefined);
  assert.equal(fields["Campaign Name"], undefined);
  assert.equal(fields["Ad Set Name"], undefined);
});

test("campaign ids map to RBS Search and RBS Ontario, and unknown ids pass through", async () => {
  assert.equal(googleCampaignName("23669008507"), "RBS Search");
  assert.equal(googleCampaignName(" 23100317251 "), "RBS Ontario");
  assert.equal(googleCampaignName("999000111"), "999000111");

  const params = new URLSearchParams();
  params.set("formID", RBS_QUOTE_FORM_ID);
  params.set("utm_source", "google");
  params.set("utm_medium", "cpc");
  params.set("utm_campaign", "23100317251");
  params.set("utm_adgroup", "19000000002");
  params.set("utm_term", "garage kits");
  params.set("name", "Pat Kim");
  params.set("email", "pat.kim@example.com");
  const request = new Request(`https://lead.example/api/webhooks/jotform?token=${encodeURIComponent(SECRET)}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const { options, captured } = captureCreate();
  const response = await handleJotformWebhook(request, options);

  assert.equal(response.status, 200);
  assert.equal(captured[0].fields.Source, "Google Ads");
  assert.equal(captured[0].fields.Platform, "Google Ads");
  assert.equal(captured[0].fields["Campaign Name"], "RBS Ontario");
  assert.equal(captured[0].fields["Ad Name"], "garage kits");
  assert.equal(captured[0].fields.Name, "Pat Kim");
});

test("a gclid alone is Google Ads and an empty keyword falls back to Google Search", async () => {
  const request = new Request("https://lead.example/api/webhooks/jotform", {
    method: "POST",
    headers: { "content-type": "application/json", "x-webhook-secret": SECRET },
    body: JSON.stringify({
      q12_gclid: "EaIaTestClick",
      q28_utm_campaign: "999000111",
      full_name: "Jules Marin",
      email: "jules.marin@example.com",
    }),
  });
  const { options, captured } = captureCreate();
  const response = await handleJotformWebhook(request, options);

  assert.equal(response.status, 200);
  assert.equal(captured[0].fields.Source, "Google Ads");
  assert.equal(captured[0].fields.Platform, "Google Ads");
  assert.equal(captured[0].fields["Campaign Name"], "999000111");
  assert.equal(captured[0].fields["Ad Name"], "Google Search");
});

test("missing or invalid webhook secret is rejected with 401 and does not write", async () => {
  const { options, captured } = captureCreate();
  const missing = await handleJotformWebhook(
    new Request("https://lead.example/api/webhooks/jotform", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Casey Reid", email: "casey.reid@example.com" }),
    }),
    options,
  );
  const invalid = await handleJotformWebhook(
    new Request("https://lead.example/api/webhooks/jotform?token=wrong-secret", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": "also-wrong" },
      body: JSON.stringify({ name: "Casey Reid", email: "casey.reid@example.com" }),
    }),
    options,
  );
  const missingBody = (await missing.json()) as { error?: string };
  const invalidBody = (await invalid.json()) as { error?: string };

  assert.equal(missing.status, 401);
  assert.equal(invalid.status, 401);
  assert.equal(missingBody.error, "Invalid webhook secret.");
  assert.equal(invalidBody.error, "Invalid webhook secret.");
  assert.equal(JSON.stringify(missingBody).includes(SECRET), false);
  assert.equal(JSON.stringify(invalidBody).includes("wrong-secret"), false);
  assert.equal(captured.length, 0);
});

test("Airtable create payload sets typecast true and stays on the Leads table", async () => {
  const previous = {
    base: process.env.AIRTABLE_BASE_ID,
    table: process.env.LEADS_TABLE_ID,
    token: process.env.AIRTABLE_TOKEN,
    demo: process.env.DEMO_MODE,
    secret: process.env.JOTFORM_WEBHOOK_SECRET,
    cron: process.env.CRON_SECRET,
    fetch: globalThis.fetch,
  };
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  process.env.LEADS_TABLE_ID = "tbl8sXU8IpSP5fGHt";
  process.env.AIRTABLE_TOKEN = "pat_test_not_real";
  process.env.DEMO_MODE = "";
  process.env.JOTFORM_WEBHOOK_SECRET = SECRET;
  delete process.env.CRON_SECRET;

  let called = 0;
  let posted = "";
  let url = "";
  globalThis.fetch = async (input, init) => {
    called += 1;
    url = String(input);
    posted = String(init?.body ?? "");
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("authorization"), "Bearer pat_test_not_real");
    return new Response(JSON.stringify({ id: RECORD_ID, fields: {} }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    const response = await POST(
      new Request(`https://lead.example/api/webhooks/jotform?token=${SECRET}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          formTitle: "RBS Website Quote Form",
          name: "Casey Reid",
          email: "casey.reid@example.com",
          utm_source: "google",
          utm_campaign: "23669008507",
          utm_term: "pole barn",
        }),
      }),
    );
    const body = (await response.json()) as { id?: string };
    const payload = JSON.parse(posted) as { fields: Record<string, string>; typecast: boolean };

    assert.equal(response.status, 200);
    assert.equal(body.id, RECORD_ID);
    assert.equal(called, 1);
    assert.equal(url, "https://api.airtable.com/v0/app6E9VKmqQAaAu4j/tbl8sXU8IpSP5fGHt");
    assert.equal(url.includes("tblMGnUG41Di1ptCC"), false);
    assert.equal(payload.typecast, true);
    assert.equal(payload.fields.Source, "Google Ads");
    assert.equal(payload.fields.Platform, "Google Ads");
    assert.equal(payload.fields["Campaign Name"], "RBS Search");
    assert.equal(payload.fields["Ad Name"], "pole barn");
    assert.equal(payload.fields["Lead Status"], "Unread");
    assert.deepEqual(Object.keys(payload).sort(), ["fields", "typecast"]);

    process.env.LEADS_TABLE_ID = "tbl8sXU8IpSP5fGHt";
    process.env.DEMO_MODE = "true";
    const demo = await POST(
      new Request(`https://lead.example/api/webhooks/jotform?token=${SECRET}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Casey Reid", email: "casey.reid@example.com" }),
      }),
    );
    const demoBody = (await demo.json()) as { error?: string };
    assert.equal(demo.status, 500);
    assert.match(demoBody.error ?? "", /demo mode/);
    assert.equal(called, 1);

    process.env.DEMO_MODE = "";
    process.env.LEADS_TABLE_ID = "tblMGnUG41Di1ptCC";
    await assert.rejects(
      () => createAirtableRecord({ fields: { Name: "Nope" }, typecast: true }),
      /META Leads/,
    );
    assert.equal(called, 1);
  } finally {
    globalThis.fetch = previous.fetch;
    restoreEnv("AIRTABLE_BASE_ID", previous.base);
    restoreEnv("LEADS_TABLE_ID", previous.table);
    restoreEnv("AIRTABLE_TOKEN", previous.token);
    restoreEnv("DEMO_MODE", previous.demo);
    restoreEnv("JOTFORM_WEBHOOK_SECRET", previous.secret);
    restoreEnv("CRON_SECRET", previous.cron);
  }
});

test("proxy allows the jotform webhook through without a session", () => {
  const webhook = proxy(
    new NextRequest("https://lead.example/api/webhooks/jotform?token=secret", { method: "POST" }),
  );
  const leads = proxy(new NextRequest("https://lead.example/api/leads", { method: "GET" }));

  assert.notEqual(webhook.status, 401);
  assert.equal(leads.status, 401);
});

test("a filled honeypot is acknowledged and not written", async () => {
  const request = new Request(`https://lead.example/api/webhooks/jotform?token=${SECRET}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Spam Bot",
      email: "spam@example.com",
      website: "http://spam.example",
    }),
  });
  const { options, captured } = captureCreate();
  const response = await handleJotformWebhook(request, options);
  const body = (await response.json()) as { ignored?: boolean; id?: string };

  assert.equal(response.status, 200);
  assert.equal(body.ignored, true);
  assert.equal(body.id, undefined);
  assert.equal(captured.length, 0);
});

test("invalid rawRequest is a 400 and a thrown save error does not echo the secret", async () => {
  const form = new FormData();
  form.set("rawRequest", "{not json");
  form.set("formID", RBS_QUOTE_FORM_ID);
  const invalid = await handleJotformWebhook(
    new Request(`https://lead.example/api/webhooks/jotform?token=${SECRET}`, { method: "POST", body: form }),
    captureCreate().options,
  );
  const invalidBody = (await invalid.json()) as { error?: string };
  assert.equal(invalid.status, 400);
  assert.match(invalidBody.error ?? "", /rawRequest/);

  const boom = await handleJotformWebhook(
    new Request("https://lead.example/api/webhooks/jotform", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": SECRET },
      body: JSON.stringify({ name: "Casey Reid", email: "casey.reid@example.com" }),
    }),
    {
      secret: SECRET,
      now: WHEN,
      createRecord: async () => {
        throw new Error(`upstream failed for secret ${SECRET}`);
      },
    },
  );
  const boomBody = (await boom.json()) as { error?: string };
  assert.equal(boom.status, 500);
  assert.equal(boomBody.error, "The quote could not be saved.");
  assert.equal(JSON.stringify(boomBody).includes(SECRET), false);
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
