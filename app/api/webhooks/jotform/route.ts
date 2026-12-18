import { createAirtableRecord } from "@/lib/airtable";
import { handleJotformWebhook } from "@/lib/jotform-webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (process.env.DEMO_MODE === "true") {
    return Response.json({ error: "JotForm webhook is disabled in demo mode." }, { status: 500 });
  }
  return handleJotformWebhook(request, {
    secret: process.env.JOTFORM_WEBHOOK_SECRET,
    createRecord: (payload) => createAirtableRecord(payload),
  });
}
