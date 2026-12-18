import { createAirtableRecord } from "@/lib/airtable";
import { handleJotformWebhook } from "@/lib/jotform-webhook";
import { afterLeadCreated } from "@/lib/lead-notify";
import { notifyCreatedLead } from "@/lib/lead-notify-run";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (process.env.DEMO_MODE === "true") {
    return Response.json({ error: "JotForm webhook is disabled in demo mode." }, { status: 500 });
  }
  const response = await handleJotformWebhook(request, {
    secret: process.env.JOTFORM_WEBHOOK_SECRET,
    createRecord: (payload) => createAirtableRecord(payload),
  });
  return afterLeadCreated(response, notifyCreatedLead);
}
