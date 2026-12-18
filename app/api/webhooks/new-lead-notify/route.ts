import { handleNewLeadNotify } from "@/lib/lead-notify";
import { liveNotifyDeps } from "@/lib/lead-notify-run";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Meta leads are created in Airtable by automation wflEQPNlIXim0LRoc, not by a Lead Centre route.
 * POST notifies one new Leads record. GET is the Vercel cron poller for anything still unmarked.
 * Email failures are logged and returned; they do not roll back the lead.
 */
async function notify(request: Request) {
  try {
    return await handleNewLeadNotify(request, liveNotifyDeps());
  } catch (error) {
    console.error("[new-lead-notify] Unhandled notification error.", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "The new-lead email could not be sent." }, { status: 500 });
  }
}

export function GET(request: Request) {
  return notify(request);
}

export function POST(request: Request) {
  return notify(request);
}
