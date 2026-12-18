import { DEFAULT_NOTIFY_EMAIL, deliveryPlan, type DeliveryPlan, type LeadEmail, type NotifyEnv } from "@/lib/lead-notify";

const LIVE_RECIPIENT = DEFAULT_NOTIFY_EMAIL;

export type MailIo = {
  fetch?: typeof fetch;
  createTransport?: (plan: Extract<DeliveryPlan, { transport: "gmail" }>) => Promise<{
    sendMail: (options: { from: string; to: string[]; subject: string; text: string; html: string }) => Promise<unknown>;
  }>;
};

export function resendRequest(message: LeadEmail, apiKey: string): { url: string; init: RequestInit } {
  return {
    url: "https://api.resend.com/emails",
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    },
  };
}

function deliveryBlocked(env: NotifyEnv): boolean {
  return process.env.NODE_ENV === "test" || process.env.LEAD_NOTIFY_DISABLE === "true" || env.NODE_ENV === "test" || env.LEAD_NOTIFY_DISABLE === "true";
}

function refusesLiveRecipient(message: LeadEmail): boolean {
  return process.env.NODE_ENV === "test" && message.to.some((address) => address.toLowerCase() === LIVE_RECIPIENT);
}

async function defaultGmailTransport(plan: Extract<DeliveryPlan, { transport: "gmail" }>) {
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: plan.user, pass: plan.pass },
  });
}

export async function performDelivery(plan: DeliveryPlan, message: LeadEmail, io: MailIo = {}): Promise<void> {
  if (refusesLiveRecipient(message)) {
    throw new Error(`Refusing to address ${LIVE_RECIPIENT} from a test.`);
  }
  if (plan.transport === "resend") {
    const request = resendRequest(message, plan.apiKey);
    const response = await (io.fetch ?? fetch)(request.url, request.init);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Resend rejected the new-lead email (${response.status}). ${text.slice(0, 180)}`);
    }
    return;
  }
  const transport = await (io.createTransport ?? defaultGmailTransport)(plan);
  await transport.sendMail({
    from: message.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

export async function deliverLeadEmail(
  message: LeadEmail,
  env: NotifyEnv = process.env,
  io: MailIo = {},
): Promise<void> {
  if (deliveryBlocked(env)) {
    throw new Error("Refusing to send a lead notification email from a test or while delivery is disabled.");
  }
  const plan = deliveryPlan(env);
  if ("error" in plan) throw new Error(plan.error);
  await performDelivery(plan, message, io);
}
