import "server-only";

import { claimNotifyLead, getNotifyLead, listNotifyLeads, markNotifyLead, releaseNotifyLead } from "@/lib/airtable";
import { handleNewLeadNotify, unnotifiedLeadsFormula, type NotifyDeps } from "@/lib/lead-notify";
import { deliverLeadEmail } from "@/lib/lead-notify-mail";

export function liveNotifyDeps(): NotifyDeps {
  return {
    env: process.env,
    now: () => new Date(),
    isDemo: () => process.env.DEMO_MODE === "true",
    createToken: () => crypto.randomUUID(),
    listUnnotified: (window) => listNotifyLeads(unnotifiedLeadsFormula(window.lookbackHours, window.sinceIso)),
    getLead: (id) => getNotifyLead(id),
    claim: (id, claim) => claimNotifyLead(id, claim),
    release: (id, claim) => releaseNotifyLead(id, claim),
    markNotified: (id, iso, claim) => markNotifyLead(id, iso, claim),
    send: (message) => deliverLeadEmail(message),
    logError: (message) => console.error(message),
    logInfo: (message) => console.info(message),
  };
}

/** Notifies Bob about a lead this app just created. Never throws, so lead creation can still succeed. */
export async function notifyCreatedLead(recordId: string): Promise<void> {
  try {
    const request = new Request("https://loyalist-lead-centre.vercel.app/api/webhooks/new-lead-notify", {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.CRON_SECRET ?? ""}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ recordId }),
    });
    const response = await handleNewLeadNotify(request, liveNotifyDeps());
    if (!response.ok) {
      const text = await response.text();
      console.error(`[new-lead-notify] Created lead ${recordId} was not emailed (${response.status}). ${text.slice(0, 300)}`);
    }
  } catch (error) {
    console.error(
      `[new-lead-notify] Created lead ${recordId} was not emailed. ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}
