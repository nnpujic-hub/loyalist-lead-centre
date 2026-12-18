import "server-only";

import { claimNotifyLead, getNotifyLead, listNotifyLeads, markNotifyLead, releaseNotifyLead } from "@/lib/airtable";
import type { NotifyDeps } from "@/lib/lead-notify";
import { unnotifiedLeadsFormula } from "@/lib/lead-notify";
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
