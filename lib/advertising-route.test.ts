import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { DELETE, PATCH } from "@/app/api/advertising/[id]/route";
import { GET, POST } from "@/app/api/advertising/route";
import { resetAdvertisingMemoryForTests } from "@/lib/advertising-service";
import { SALES_LEADS_TABLE_ID, META_LEADS_TABLE_ID } from "@/lib/marketing-guard";
import { issueSessionToken } from "@/lib/session";

declare global {
  var __TEST_SESSION_TOKEN__: string | undefined;
}

type FetchCall = { url: string; method: string; body: unknown };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installSession() {
  process.env.SESSION_SECRET = "test-session-secret";
  process.env.DEMO_MODE = "";
  globalThis.__TEST_SESSION_TOKEN__ = issueSessionToken();
}

function assertLeadTablesUntouched(url: string) {
  assert.equal(url.includes(SALES_LEADS_TABLE_ID), false);
  assert.equal(url.includes(META_LEADS_TABLE_ID), false);
  assert.equal(url.includes("tblAXIk5T4wOIWLho"), false);
  assert.match(url, /\/Advertising(\?|\/|$)/);
}

describe("advertising routes", { concurrency: false }, () => {
test("GET /api/advertising requires a session", async () => {
  delete globalThis.__TEST_SESSION_TOKEN__;
  process.env.SESSION_SECRET = "test-session-secret";
  process.env.DEMO_MODE = "";
  const response = await GET();
  assert.equal(response.status, 401);
});

test("GET /api/advertising falls back to the verified log when the Advertising table is missing", async (t) => {
  installSession();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
  const original = global.fetch;
  const calls: string[] = [];
  global.fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    assertLeadTablesUntouched(url);
    return jsonResponse({ error: { type: "TABLE_NOT_FOUND", message: "Could not find table Advertising" } }, 404);
  };
  t.after(() => {
    global.fetch = original;
  });

  const response = await GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.storage, "seed");
  assert.equal(body.currency, "CAD");
  assert.equal(calls.length > 0, true);
  assert.equal(
    body.entries.some((entry: { id: string }) => entry.id === "meta-eastern-ontario-30day-2026-2027"),
    true,
  );
  assert.equal(
    body.entries.some((entry: { id: string; costCad: number }) => entry.id === "gads-rbs-ontario-pmax-2025-2026" && entry.costCad === 2697.14),
    true,
  );
  assert.match(body.notice, /verified log/);
});

test("GET /api/advertising merges an empty Advertising table with the verified seed", async (t) => {
  installSession();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
  const original = global.fetch;
  global.fetch = async (input) => {
    assertLeadTablesUntouched(String(input));
    return jsonResponse({ records: [] });
  };
  t.after(() => {
    global.fetch = original;
  });

  const response = await GET();
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.storage, "airtable");
  assert.equal(body.notice, null);
  assert.equal(body.entries.length, 18);
});

test("GET /api/advertising lets an Airtable row replace the matching verified entry", async (t) => {
  installSession();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
  const original = global.fetch;
  global.fetch = async (input) => {
    assertLeadTablesUntouched(String(input));
    return jsonResponse({
      records: [
        {
          id: "recAdvertTest0001",
          fields: {
            Name: "RBS Eastern Ontario Leads — 30-Day",
            Platform: "Meta",
            Status: "Paused",
            "Seed Id": "meta-eastern-ontario-30day-2026-2027",
            "Cost CAD": 900,
            "Start Date": "2026-12-18",
            "End Date": "2027-01-17",
            "Date Label": "Dec 18, 2026 – Jan 17, 2027 (30 days)",
            "Channel Detail": "Facebook & Instagram",
          },
        },
      ],
    });
  };
  t.after(() => {
    global.fetch = original;
  });

  const response = await GET();
  const body = await response.json();
  const flight = body.entries.find((entry: { seedId: string | null }) => entry.seedId === "meta-eastern-ontario-30day-2026-2027");
  assert.equal(flight.id, "recAdvertTest0001");
  assert.equal(flight.status, "Paused");
  assert.equal(flight.costCad, 900);
  assert.equal(body.entries.filter((entry: { seedId: string | null }) => entry.seedId === "meta-eastern-ontario-30day-2026-2027").length, 1);
});

test("POST, PATCH, and DELETE /api/advertising write only the Advertising table", async (t) => {
  installSession();
  resetAdvertisingMemoryForTests();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
  const calls: FetchCall[] = [];
  const records: { id: string; fields: Record<string, unknown> }[] = [];
  const original = global.fetch;
  global.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as { fields?: Record<string, unknown> }) : null;
    calls.push({ url, method, body });
    assertLeadTablesUntouched(url);
    if (method === "GET") return jsonResponse({ records });
    if (method === "POST") {
      const created = { id: records.length === 0 ? "recAdvertTest0002" : "recAdvertTest0003", fields: body?.fields ?? {} };
      records.push(created);
      return jsonResponse(created);
    }
    if (method === "PATCH") {
      const id = url.split("/").pop() ?? "";
      const found = records.find((record) => record.id === id);
      if (found && body?.fields) found.fields = { ...found.fields, ...body.fields };
      return jsonResponse(found ?? { id, fields: body?.fields ?? {} });
    }
    if (method === "DELETE") return jsonResponse({ id: url.split("/").pop(), deleted: true });
    return jsonResponse({ error: { message: "unexpected" } }, 500);
  };
  t.after(() => {
    global.fetch = original;
    resetAdvertisingMemoryForTests();
  });

  const created = await POST(
    new Request("http://localhost/api/advertising", {
      method: "POST",
      body: JSON.stringify({
        name: "Spring booth deposit",
        platform: "Partner",
        status: "Planned",
        costCad: 500,
        startDate: "2027-03-01",
        endDate: "2027-03-03",
        channelDetail: "County fair",
      }),
    }),
  );
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.entry.name, "Spring booth deposit");
  assert.equal(createdBody.entry.costCad, 500);
  const post = calls.find((call) => call.method === "POST");
  assert.equal(post?.body && typeof post.body === "object" && "typecast" in post.body ? post.body.typecast : null, true);
  const fields = post?.body && typeof post.body === "object" && "fields" in post.body ? post.body.fields : null;
  assert.equal(fields && typeof fields === "object" && "Name" in fields ? fields.Name : null, "Spring booth deposit");
  assert.equal(fields && typeof fields === "object" && "Cost CAD" in fields ? fields["Cost CAD"] : null, 500);

  calls.length = 0;
  const updated = await PATCH(
    new Request("http://localhost/api/advertising/recAdvertTest0002", {
      method: "PATCH",
      body: JSON.stringify({
        name: "Spring booth deposit",
        platform: "Partner",
        status: "Planned",
        costCad: 650,
        startDate: "2027-03-01",
        endDate: "2027-03-03",
      }),
    }),
    { params: Promise.resolve({ id: "recAdvertTest0002" }) },
  );
  assert.equal(updated.status, 200);
  assert.equal(calls.some((call) => call.method === "PATCH" && call.url.endsWith("/recAdvertTest0002")), true);

  calls.length = 0;
  const removed = await DELETE(new Request("http://localhost/api/advertising/print-consumables-2027"), {
    params: Promise.resolve({ id: "print-consumables-2027" }),
  });
  assert.equal(removed.status, 200);
  const tombstone = calls.find((call) => call.method === "POST");
  const tombstoneFields = tombstone?.body && typeof tombstone.body === "object" && "fields" in tombstone.body ? tombstone.body.fields : null;
  assert.equal(tombstoneFields && typeof tombstoneFields === "object" && "Deleted" in tombstoneFields ? tombstoneFields.Deleted : null, true);
  assert.equal(
    tombstoneFields && typeof tombstoneFields === "object" && "Seed Id" in tombstoneFields ? tombstoneFields["Seed Id"] : null,
    "print-consumables-2027",
  );
});

test("POST /api/advertising reports a missing table instead of failing closed", async (t) => {
  installSession();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
  const original = global.fetch;
  global.fetch = async (input, init) => {
    assertLeadTablesUntouched(String(input));
    if ((init?.method ?? "GET") === "GET") {
      return jsonResponse({ error: { type: "TABLE_NOT_FOUND", message: "Could not find table Advertising" } }, 404);
    }
    return jsonResponse({ error: { type: "TABLE_NOT_FOUND", message: "Could not find table Advertising" } }, 404);
  };
  t.after(() => {
    global.fetch = original;
  });

  const response = await POST(
    new Request("http://localhost/api/advertising", {
      method: "POST",
      body: JSON.stringify({ name: "New banner", platform: "Meta", status: "Planned", costCad: 100 }),
    }),
  );
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /Advertising table/);
});

test("advertising refuses a table id that points at Leads", async () => {
  installSession();
  process.env.AIRTABLE_TOKEN = "pat_test";
  process.env.AIRTABLE_BASE_ID = "app6E9VKmqQAaAu4j";
  process.env.AIRTABLE_ADVERTISING_TABLE_ID = SALES_LEADS_TABLE_ID;
  process.env.LEADS_TABLE_ID = SALES_LEADS_TABLE_ID;
  const response = await GET();
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.match(body.error, /Leads/);
  delete process.env.AIRTABLE_ADVERTISING_TABLE_ID;
});
});
