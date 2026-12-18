# Rural Building Solutions Lead Centre

Sales desk for Meta ad leads, plus a separate marketing relationships book. The team signs in with a shared password, works the Leads table in Airtable, and can run the same screens with sample data when no token is available.

New Meta leads are created in Leads by an Airtable automation. This app does not write to the META Leads table. Sales screens only read and write Leads (`tbl8sXU8IpSP5fGHt`). Marketing screens only read and write Marketing Relationships (`tblAXIk5T4wOIWLho`). Both live in the Lead Pipeline base (`app6E9VKmqQAaAu4j`). Sales select options (call outcome, close outcome, non-qualified reason, and the rest) are loaded from the Airtable metadata API at runtime.

Times are shown in America/Toronto.

## Demo mode

Demo mode renders sample leads and does not call Airtable, so you can click through the desk without a token.

```bash
cp .env.example .env.local
```

In `.env.local`:

```bash
DEMO_MODE=true
```

If `TEAM_PASSWORD` is empty, the password is `loyalist`. If `SESSION_SECRET` is empty, a demo-only signing secret is used. Do not deploy with `DEMO_MODE=true`.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The dashboard refreshes about once a minute. Opening an Unread lead marks it Read and sets Read At.

## Demo screenshots

Desktop:

![Sign in](docs/screenshots/login-desktop.png)
![Dashboard](docs/screenshots/dashboard-desktop.png)
![Lead detail](docs/screenshots/lead-detail-desktop.png)

Phone:

![Sign in on a phone](docs/screenshots/login-mobile.png)
![Dashboard on a phone](docs/screenshots/dashboard-mobile.png)
![Lead detail on a phone](docs/screenshots/lead-detail-mobile.png)

## Airtable token

1. Open [airtable.com/create/tokens](https://airtable.com/create/tokens).
2. Name the token something like `Loyalist Homes Lead Centre`.
3. Add these scopes:
   - `data.records:read`
   - `data.records:write`
   - `schema.bases:read`
4. Under Access, add **only** the Lead Pipeline base (`app6E9VKmqQAaAu4j`). Airtable grants a token to a whole base, not one table. Sales routes still refuse every table except Leads. Marketing routes refuse every table except Marketing Relationships. Neither path reads or writes META Leads.
5. Create the token and copy it once. It is the `AIRTABLE_TOKEN` value.

`schema.bases:read` is what lets the app load single-select options (and see which fields exist) from `GET /v0/meta/bases/{baseId}/tables`. Missing fields are skipped instead of breaking the page. `Assigned To` is an Airtable collaborator field, so the assign list is people already present on Leads, not a hardcoded roster.

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `AIRTABLE_TOKEN` | Server only | Airtable personal access token |
| `AIRTABLE_BASE_ID` | Server only | `app6E9VKmqQAaAu4j` |
| `LEADS_TABLE_ID` | Server only | `tbl8sXU8IpSP5fGHt` |
| `AIRTABLE_MARKETING_TABLE_ID` | Server only | Optional. Marketing Relationships table. Defaults to `tblAXIk5T4wOIWLho` |
| `TEAM_PASSWORD` | Server only | Shared sales-team password |
| `SESSION_SECRET` | Server only | Signs the `lh_session` httpOnly cookie |
| `DEMO_MODE` | Server only | `true` uses sample leads and never calls Airtable |
| `JOTFORM_WEBHOOK_SECRET` | Server only | Shared secret for `POST /api/webhooks/jotform` |
| `NEW_LEAD_NOTIFY_EMAILS` | Server only | Who gets a new-lead email. Defaults to `bob@ruralbuildingsolutions.ca`. Comma-separate addresses to add people. |
| `CRON_SECRET` | Server only | Shared secret for the cron poller and `POST /api/webhooks/new-lead-notify` |
| `RESEND_API_KEY` | Server only | Resend API key. Used when set, ahead of Gmail. |
| `LEAD_NOTIFY_FROM` | Server only | From address. Required for Resend. A verified sender on that account. |
| `GMAIL_USER` | Server only | Gmail address used when Resend is not set |
| `GMAIL_APP_PASSWORD` | Server only | Gmail app password for `GMAIL_USER` |
| `NEW_LEAD_NOTIFY_SINCE` | Server only | Optional. Poller ignores Leads created before this time. Defaults to `2026-12-18T00:00:00.000Z`. |
| `NEW_LEAD_NOTIFY_LOOKBACK_HOURS` | Server only | Optional. Poller window in hours. Defaults to 36, maximum 168. |
| `LEAD_CENTRE_URL` | Server only | Optional. Link in the email. Defaults to `https://loyalist-lead-centre.vercel.app`. |
| `LEAD_NOTIFY_DISABLE` | Server only | Optional. `true` logs and does not send. |

Do not put the token, password, session secret, cron secret, JotForm secret, or email credentials in `NEXT_PUBLIC_` variables. The browser talks only to the Next.js API routes.

## New lead email

Bob Taylor (`bob@ruralbuildingsolutions.ca`) gets an email when a lead lands in Leads. Meta Instant Form leads arrive in META Leads through Zapier, and Airtable automation `wflEQPNlIXim0LRoc` copies a new row into Leads. JotForm quote submissions are created by `POST /api/webhooks/jotform`, which emails Bob after the row is saved. A mail failure is logged and does not fail the quote save.

Two paths send the same email, and both refuse to send it twice for one record:

- `POST /api/webhooks/new-lead-notify` with `{ "recordId": "rec..." }` for the record the automation just created.
- `GET /api/webhooks/new-lead-notify` on a Vercel cron (`0 12 * * *` in `vercel.json`, noon UTC) for any recent Leads row that is still unmarked.

The route is public in `proxy.ts` (no session cookie) and rejects any request that does not send `Authorization: Bearer <CRON_SECRET>` or `x-lead-notify-secret`. Vercel Cron sends the bearer header when `CRON_SECRET` is set. Demo mode and `LEAD_NOTIFY_DISABLE=true` do not send.

Idempotency uses two fields on Leads: `Notification Sent At` (`fldd3BdixOQQ2awWM`) and `Notification Claim` (`fld7uIinDszO2llOT`). A send writes a claim, re-reads it, sends, then stamps `Notification Sent At`. A second call for that record does not send again. If the stamp fails after a successful send, the next call records the stamp and does not send another email. If the send fails, the claim is cleared, the error is logged, and the lead row is left in place.

The poller only considers rows created after `NEW_LEAD_NOTIFY_SINCE` (default `2026-12-18T00:00:00.000Z`) and inside the lookback window, so the existing pipeline is not emailed when this turns on. Set `NEW_LEAD_NOTIFY_SINCE` to the UTC time you enable it if leads already created today should stay quiet. An explicit webhook still notifies the record it is given.

The subject is `New Lead: <Lead Name> (<Source / Platform>)`. The body lists name, phone, email, location (postal code), source / platform, campaign / ad name, form name, and notes / project details (client comments, then notes), plus a button to the desk.

On Vercel, set `CRON_SECRET` and either `RESEND_API_KEY` plus `LEAD_NOTIFY_FROM`, or `GMAIL_USER` plus `GMAIL_APP_PASSWORD`. This project is on the Hobby plan, which only allows a cron that runs once a day, so `vercel.json` uses noon UTC. That sweep catches anything still unmarked from the last 36 hours. The Airtable script below is what emails Bob when the lead lands. On Pro, the schedule can be `*/5 * * * *`.

After this is deployed, add a **Run a script** step inside both branches of automation `wflEQPNlIXim0LRoc`, after the Create record step. Give the script an input variable `recordId` set to that step's record id, and an automation secret `CRON_SECRET` with the same value as Vercel.

```javascript
const config = input.config();
const response = await fetch("https://loyalist-lead-centre.vercel.app/api/webhooks/new-lead-notify", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${input.secret("CRON_SECRET")}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ recordId: config.recordId }),
});
if (!response.ok) {
  const text = await response.text();
  throw new Error(`New lead email failed (${response.status}): ${text.slice(0, 300)}`);
}
```

A failed script does not remove the Leads row. The cron poller will try again while the row is still inside the window and `Notification Sent At` is empty.

## RBS quote form webhook

`POST /api/webhooks/jotform` files Rural Building Solutions quote submissions from JotForm form `250565325609055` (embedded on `https://ruralbuildingsolutions.ca/request-a-quote-1`) onto the Leads table. It does not read or write META Leads.

JotForm sends `multipart/form-data` with `rawRequest` as a JSON string. The route also accepts `application/json` and `application/x-www-form-urlencoded`. The shared secret is checked with a hash comparison against `?token=` or the `x-webhook-secret` header. A missing or wrong secret returns 401. `proxy.ts` leaves this path unsigned-in so JotForm can post without a session cookie. Demo mode refuses the webhook and does not call Airtable.

Google Ads account `384-128-6686` lands people on the quote page with `utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_adgroup={adgroupid}&utm_term={keyword}` plus `gclid`. When `utm_source` is `google` or `gclid` is present, the lead is `Source` and `Platform` `Google Ads`. Campaign `23669008507` is stored as `RBS Search`, `23100317251` as `RBS Ontario`, and any other campaign id is stored as sent. The keyword goes in `Ad Name` (`Google Search` when the keyword is empty) and the ad group id goes in `Ad Set Name`. Every other quote is `Source` and `Platform` `Website`. The create always sends `typecast: true`, so Airtable can add `Google Ads` to the Source select the first time it arrives. `Lead Status` is `Unread`. The Leads table has no Company column, so the brand is the form name (`RBS Website Quote Form` when JotForm does not send a title).

Webhook URL:

```text
https://<lead-centre-host>/api/webhooks/jotform?token=<JOTFORM_WEBHOOK_SECRET>
```

### JotForm hidden fields

In the form builder for `250565325609055`, add six Short Text elements. For each one, open Properties → Advanced, turn on **Hide field**, then set Field Details → Unique Name to exactly:

- `utm_source`
- `utm_medium`
- `utm_campaign`
- `utm_adgroup`
- `utm_term`
- `gclid`

JotForm prefills a hidden field when that unique name is a query parameter on the form iframe URL.

Settings → Integrations → Webhooks → add the URL above. JotForm has no custom-header field, so the secret stays in `?token=`.

### GoDaddy iframe

The quote page is a GoDaddy Website Builder HTML block. GoDaddy puts that HTML in a `srcdoc` iframe, and the block currently embeds `JotFormIFrame-250565325609055` plus `jotformEmbedHandler`. The handler copies the query string from its own window. Inside `srcdoc` that window is `about:srcdoc`, so the `utm_*` values and `gclid` on `https://ruralbuildingsolutions.ca/request-a-quote-1` never reach the form.

Edit the HTML block and keep the same iframe id. Copy the top window’s query string onto the JotForm iframe `src` before `jotformEmbedHandler` runs. The handler then keeps those parameters and adds `isIframeEmbed` and `parentURL`.

```html
<iframe
  id="JotFormIFrame-250565325609055"
  title="Request a Quote"
  allowtransparency="true"
  allow="geolocation; microphone; camera; fullscreen"
  src="https://form.jotform.com/250565325609055"
  frameborder="0"
  style="min-width:100%;max-width:100%;height:539px;border:none;"
  scrolling="no"
></iframe>
<script src="https://cdn.jotfor.ms/s/umd/latest/for-form-embed-handler.js"></script>
<script>
(function () {
  var iframe = document.getElementById("JotFormIFrame-250565325609055");
  if (!iframe) return;
  var search = "";
  try { search = window.top.location.search || ""; }
  catch (e) { search = window.location.search || ""; }
  if (search.length > 1) {
    var src = iframe.getAttribute("src") || "";
    var base = src.split("?")[0];
    var existing = src.indexOf("?") === -1 ? "" : src.slice(src.indexOf("?") + 1);
    var incoming = search.replace(/^\?/, "");
    iframe.src = base + "?" + (existing ? existing + "&" + incoming : incoming);
  }
  if (window.jotformEmbedHandler) {
    window.jotformEmbedHandler("iframe[id='JotFormIFrame-250565325609055']", "https://form.jotform.com/");
  }
})();
</script>
```

Publish the GoDaddy page after replacing the block. A visit to `https://ruralbuildingsolutions.ca/request-a-quote-1?utm_source=google&utm_medium=cpc&utm_campaign=23669008507&utm_adgroup=TEST&utm_term=pole%20barn&gclid=test` should show those parameters on the JotForm iframe `src`. Do not submit the form while checking, or a real Leads row will be created.

## Local live data

```bash
cp .env.example .env.local
```

Fill in `AIRTABLE_TOKEN`, `TEAM_PASSWORD`, and `SESSION_SECRET`. Leave `DEMO_MODE` empty. Then `npm run dev`.

## Deploy on Vercel

The app is a Next.js App Router project. Vercel detects the framework.

1. Push this repository to GitHub.
2. In Vercel, choose **Add New Project** and import the repository.
3. Framework preset: Next.js. Build command `npm run build`. Output is the Next.js default.
4. Add the environment variables above for Production and Preview. Set `DEMO_MODE` to empty or `false`. Use a long random `SESSION_SECRET` (for example `openssl rand -base64 32`).
5. Deploy. Later changes on the connected branch deploy automatically.

The session cookie is `httpOnly`, `SameSite=Lax`, and `Secure` in production. It lasts 7 days.

## Swapping the login later

The password check lives in `lib/password.ts`. A valid sign-in calls `issueSessionToken` in `lib/session.ts`, which sets a signed httpOnly cookie. Pages and API routes only ask `readSession` / `requireSession` whether that cookie is valid.

To plug this into Loyalist Homes OS or an SSO provider, replace the login route with the provider callback and issue a session (today the subject is `"team"`; it can become a user id). The dashboard, lead routes, and `proxy.ts` gate can stay as they are.

## Marketing relationships

`/marketing` is a separate book for partners, suppliers, media, and community contacts. It does not change lead counts, unread alerts, or sales reports. The list can be filtered by status and relationship type, and searched by organization, contact name, location, and summary. Each relationship shows when it was created (`record.createdTime`) and last updated. Last updated is the Airtable formula `Last Updated At` (`LAST_MODIFIED_TIME()`), then Last Contacted At, then the created time. That formula is read-only and is never written.

Adding a relationship writes only to Marketing Relationships. An optional initial note is prepended to Notes Log with an America/Toronto stamp and sets Last Contacted At. On a relationship, Add note does the same thing and leaves the other fields alone. Phone, email, and website open `tel:`, `mailto:`, and the link when those fields are filled in. Delete asks for confirmation, then removes that one record.

`DEMO_MODE=true` uses sample relationships and does not call Airtable.

## Reports

`/reports` summarizes response speed for the signed-in team. The default range is the last 30 days. A lead counts as contacted at the earliest of Called At, Messaged At, and Emailed At. Created time is Meta Created At, then a parseable Lead Created Time, then the Airtable record time. Rates show n/a when the range has no leads.

## What the desk writes

Actions update Leads only, with `typecast: true` where a select or collaborator value is sent:

- Opening an Unread lead sets Lead Status to Read, Read At, and Last Action to Marked Read, and prepends `Status changed: Unread -> Read` to Activity Log.
- Mark as Unread sets Lead Status back to Unread, logs the change, and returns to the lead list so opening the record does not immediately mark it Read again.
- Status buttons, call outcomes, estimates, follow-up dates, assignment, and notes each prepend a timestamped Activity Log line and update Last Action and Last Action At.
- Call opens the `tel:` link immediately, then records Called At, Last Action `Called`, Last Action At, and Lead Status Called. The line is prepended to Activity Log.
- Reply on Facebook opens the inbox in a new tab and records Messaged At, Last Action `Messaged on Facebook`, Last Action At, and Lead Status Messaged.
- Email opens `mailto:` and records Emailed At, Last Action `Emailed`, Last Action At, and Lead Status Emailed.
- Each of those three clicks is logged with `typecast: true` through `POST /api/leads/[id]/action`. The call-outcome buttons still set Call Outcome and the matching Last Action (`Called - Answered`, `Called - No Answer`, `Left Voicemail`, and any other options Airtable returns).
- Qualified, Non-Qualified (with a reason), and Closed (Won or Lost) update Lead Status.
- Estimate sent sets Estimate Sent At and, if you enter one, Estimate Amount.
- Follow-up date writes Follow-up Date.
- Add note appends a timestamped line to Notes. It does not replace what is already there.

Formula fields (Call, Reply on Facebook, Email Link, Open META Record, Platform Name, Days Since Lead, Follow-up Due) are read-only.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run typecheck
npm run test
```
