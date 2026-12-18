import { LeadError } from "@/lib/errors";
import {
  buildLeadFields,
  readJotformSubmission,
  requestSecrets,
  secretsMatch,
  toAirtableCreatePayload,
  type AirtableCreatePayload,
} from "@/lib/jotform";

export type JotformWebhookOptions = {
  secret: string | undefined;
  now?: Date;
  createRecord: (payload: AirtableCreatePayload) => Promise<{ id: string }>;
};

export async function handleJotformWebhook(request: Request, options: JotformWebhookOptions): Promise<Response> {
  const expected = options.secret?.trim() ?? "";
  if (!expected) {
    return Response.json({ error: "JotForm webhook is not configured." }, { status: 500 });
  }
  const provided = requestSecrets(request);
  if (provided.length === 0 || !provided.some((value) => secretsMatch(value, expected))) {
    return Response.json({ error: "Invalid webhook secret." }, { status: 401 });
  }

  try {
    const submission = await readJotformSubmission(request);
    if (submission.honeypot) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }
    const fields = buildLeadFields(submission, options.now ?? new Date());
    const record = await options.createRecord(toAirtableCreatePayload(fields));
    if (!record?.id) {
      return Response.json({ error: "The quote could not be saved." }, { status: 502 });
    }
    return Response.json({ id: record.id }, { status: 200 });
  } catch (error) {
    if (error instanceof LeadError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("JotForm webhook failed");
    return Response.json({ error: "The quote could not be saved." }, { status: 500 });
  }
}
