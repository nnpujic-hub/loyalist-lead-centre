import Image from "next/image";
import Link from "next/link";

import { PrintButton } from "@/components/print-button";
import { StatusBadge } from "@/components/status-badge";
import { PIPELINE_STATUSES } from "@/lib/reports";

const STATUS_MEANING: Record<(typeof PIPELINE_STATUSES)[number], string> = {
  Unread: "New inquiry. Nobody has opened it yet.",
  Read: "Opened. Set on its own when you open an Unread lead.",
  Called: "A call was logged.",
  Messaged: "A Facebook message was logged.",
  Emailed: "An email was logged.",
  Qualified: "Worth keeping in the pipeline.",
  "Non-Qualified": "Not a fit. A reason is saved with it.",
  Closed: "Finished, saved as Won or Lost.",
};

const SOURCES = [
  {
    mark: "M",
    name: "Meta Ads",
    detail: "Facebook and Instagram lead forms.",
    tone: "bg-navy",
  },
  {
    mark: "G",
    name: "Google Ads",
    detail: "Search clicks. Saved with source Google Ads.",
    tone: "bg-accent",
  },
  {
    mark: "W",
    name: "Website",
    detail: "Other quotes from the RBS site. Saved with source Website.",
    tone: "bg-ink",
  },
  {
    mark: "J",
    name: "Jotform",
    detail: "The quote form that files Google Ads and website requests here.",
    tone: "bg-success",
  },
] as const;

const STEPS = [
  {
    n: "1",
    title: "Open an Unread lead",
    body: "Open it to see the phone, email, source, and what they wrote about the project. Opening an Unread lead marks it Read, so the team knows someone has looked.",
  },
  {
    n: "2",
    title: "Reach out",
    body: "Use the buttons on the lead. Call dials the phone. Facebook opens the inbox so you can message them. Email starts a message to their address. Each click logs the action and the time, and the status moves to Called, Messaged, or Emailed.",
  },
  {
    n: "3",
    title: "Update the status",
    body: "As the lead moves, set the status with the buttons on the lead. The names and colours are the same ones on the lead list.",
  },
  {
    n: "4",
    title: "Add a note",
    body: "Press Add note. Write what was said and what happens next. The note stays on the lead, and Activity gets a new line so the next person can pick it up.",
  },
] as const;

const REPORTS = [
  {
    title: "Lead volume by channel",
    detail: "How many leads came in from each source.",
  },
  {
    title: "Speed-to-lead",
    detail: "Time until the first call, Facebook reply, or email.",
  },
  {
    title: "Lead quality",
    detail: "Qualified, Non-Qualified, and Closed.",
  },
  {
    title: "Marketing ROI",
    detail: "The close rate, so you can see how the pipeline finishes.",
  },
] as const;

function BackToLeads({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-navy ${className}`}
    >
      Back to Leads
    </Link>
  );
}

export function HelpGuide() {
  return (
    <main id="content" className="print-exact mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">Quick team guide</p>
          <h1 className="mt-1 font-display text-4xl uppercase tracking-wide sm:text-5xl">Help</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Every inquiry lands in one place. Work it here, and reporting stays up to date.
          </p>
        </div>
        <BackToLeads className="print:hidden" />
      </div>

      <section aria-labelledby="arrive-heading" className="grid gap-3">
        <div>
          <h2 id="arrive-heading" className="font-display text-2xl uppercase tracking-wide sm:text-3xl">
            They arrive as Unread
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Meta Ads, Google Ads, website quotes, and Jotform submissions file themselves onto the lead list. Each one starts as Unread.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SOURCES.map((source) => (
            <li key={source.name} className="flex overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
              <span className={`flex w-11 shrink-0 items-center justify-center font-display text-lg text-white ${source.tone}`}>
                {source.mark}
              </span>
              <span className="min-w-0 px-3 py-3">
                <span className="block text-sm font-semibold">{source.name}</span>
                <span className="mt-1 block text-sm leading-5 text-muted">{source.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-sm">
          <StatusBadge status="Unread" />
          <p className="text-sm leading-6">New inquiries wait here until someone opens them.</p>
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="grid gap-3">
        <h2 id="steps-heading" className="font-display text-2xl uppercase tracking-wide sm:text-3xl">
          Four steps on a lead
        </h2>
        <ol className="grid gap-3 md:grid-cols-2">
          {STEPS.map((step) => (
            <li key={step.n} className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">
                  {step.n}
                </span>
                <h3 className="font-display text-xl uppercase tracking-wide">{step.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted">{step.body}</p>
              {step.n === "2" ? (
                <div className="mt-3 flex flex-wrap gap-2" aria-hidden="true">
                  <span className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white">Call</span>
                  <span className="inline-flex min-h-11 items-center rounded-xl bg-navy px-4 text-sm font-semibold text-white">
                    Facebook
                  </span>
                  <span className="inline-flex min-h-11 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink">
                    Email
                  </span>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="status-heading" className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
        <h2 id="status-heading" className="font-display text-2xl uppercase tracking-wide sm:text-3xl">
          Lead statuses
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          These are the Lead Status values on the list and on the lead. The badge colours match the app.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {PIPELINE_STATUSES.map((status) => (
            <li key={status} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-3">
              <StatusBadge status={status} />
              <span className="text-sm leading-5">{STATUS_MEANING[status]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-6 text-muted">
          Non-Qualified asks for a reason, then Save as non-qualified. Closed asks for Won or Lost. Mark as Unread sends a lead back to the queue.
        </p>
      </section>

      <section aria-labelledby="rule-heading" className="overflow-hidden rounded-2xl bg-ink text-white shadow-sm">
        <div className="h-1.5 bg-accent" />
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">The rule that makes it work</p>
          <h2 id="rule-heading" className="mt-2 font-display text-3xl uppercase tracking-wide sm:text-4xl">
            One simple rule
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/85">
            When every lead is worked and updated inside the Lead Centre, Reports updates on its own. Leadership gets lead volume by channel, speed-to-lead, lead quality, and marketing ROI from the same record.
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {REPORTS.map((item) => (
              <li key={item.title} className="rounded-xl bg-white/10 px-3 py-3">
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="mt-1 text-sm leading-5 text-white/75">{item.detail}</p>
              </li>
            ))}
          </ul>
          <Link href="/reports" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline print:hidden">
            Open Reports
          </Link>
        </div>
      </section>

      <section aria-labelledby="picture-heading" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="max-w-2xl">
            <h2 id="picture-heading" className="font-display text-2xl uppercase tracking-wide sm:text-3xl">
              From lead sources to reporting
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              The same path, in one picture. On a lead, the reach-out buttons are Call, Facebook, and Email. Facebook is how you message them. The picture calls that step Chat.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link
              href="/help/diagram"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-dark"
            >
              Open full size
            </Link>
            <PrintButton />
          </div>
        </div>
        <figure className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm print:break-inside-avoid print:shadow-none">
          <Image
            src="/rbs-lead-centre-flowchart.svg"
            alt="Flow of the Lead Centre. Meta Ads, Google Ads, the RBS website, and Jotform feed the intake hub as Unread. The team reaches out, updates status, and adds notes. Reporting then shows volume by channel, speed-to-lead, quality, and marketing ROI."
            width={1920}
            height={1080}
            unoptimized
            sizes="(min-width: 1152px) 1152px, 100vw"
            className="h-auto w-full"
          />
        </figure>
      </section>

      <div className="print:hidden">
        <BackToLeads />
      </div>
    </main>
  );
}
