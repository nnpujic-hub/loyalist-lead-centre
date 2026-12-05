"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/button";
import { draftPayload, MarketingFields, toDraft, type MarketingDraft } from "@/components/marketing-form";
import { MarketingStatusBadge } from "@/components/marketing-status-badge";
import { MarketingTiming } from "@/components/marketing-timing";
import { Shell } from "@/components/shell";
import { ApiError, api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { parseNotesLog } from "@/lib/marketing-notes";
import type { MarketingRelationship, MarketingResponse } from "@/lib/marketing-types";
import { contactLine, contactedLabel, emailHref, followUpLabel, followUpState, phoneHref, reportHref, websiteHref } from "@/lib/marketing-view";

const actionClass = {
  primary: "bg-accent text-white hover:bg-accent-dark",
  navy: "bg-navy text-white hover:bg-navy-dark",
  ghost: "border border-line bg-white text-ink hover:border-navy",
} as const;

function ActionLink({
  href,
  children,
  variant,
  external = false,
}: {
  href: string;
  children: ReactNode;
  variant: keyof typeof actionClass;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold ${actionClass[variant]}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

function Section({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">{eyebrow}</p>
      <h2 className="mt-1 font-display text-2xl uppercase tracking-wide">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function MarketingDetail({ id }: { id: string }) {
  const router = useRouter();
  const [relationship, setRelationship] = useState<MarketingRelationship | null>(null);
  const [draft, setDraft] = useState<MarketingDraft | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<"save" | "note" | "delete" | null>(null);
  const [note, setNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const payload = await api<MarketingResponse>(`/api/marketing/${id}`);
        if (cancelled) return;
        setRelationship(payload.relationship);
        setDraft(toDraft(payload.relationship));
        setDemo(payload.demo);
        setError("");
      } catch (caught) {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 401) {
          router.push("/login");
          return;
        }
        setError(caught instanceof Error ? caught.message : "Could not open this relationship.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, router]);

  async function saveDetails() {
    if (!draft) return;
    setPending("save");
    setError("");
    try {
      const payload = await api<MarketingResponse>(`/api/marketing/${id}`, {
        method: "PATCH",
        body: JSON.stringify(draftPayload(draft)),
      });
      setRelationship(payload.relationship);
      setDraft(toDraft(payload.relationship));
      setDemo(payload.demo);
      setNotice("Saved.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not save those changes.");
    } finally {
      setPending(null);
    }
  }

  async function addNote() {
    setPending("note");
    setError("");
    try {
      const payload = await api<MarketingResponse>(`/api/marketing/${id}/notes`, {
        method: "POST",
        body: JSON.stringify({ text: note }),
      });
      setRelationship(payload.relationship);
      setDemo(payload.demo);
      setNote("");
      setNotice("Note added.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not add that note.");
    } finally {
      setPending(null);
    }
  }

  async function removeRelationship() {
    setPending("delete");
    setError("");
    try {
      await api<{ ok: boolean }>(`/api/marketing/${id}`, { method: "DELETE" });
      router.push("/marketing");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not delete that relationship.");
      setPending(null);
    }
  }

  const busy = pending !== null;
  const entries = parseNotesLog(relationship?.notesLog ?? "");
  const callHref = relationship ? phoneHref(relationship.phone) : "";
  const mailHref = relationship ? emailHref(relationship.email) : "";
  const siteHref = relationship ? websiteHref(relationship.website) : "";
  const mediaReportHref = relationship ? reportHref(relationship.mediaOptionsReport) : "";
  const followUp = followUpState(relationship?.nextFollowUp);

  return (
    <Shell demo={demo}>
      <main id="content" className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5">
        <Link href="/marketing" className="min-h-11 self-start text-sm font-semibold text-navy">
          All relationships
        </Link>

        {loading ? <div className="h-40 animate-pulse rounded-2xl bg-white" /> : null}
        {error ? (
          <p role="alert" className="rounded-2xl border border-accent bg-white px-4 py-3 text-sm text-accent-dark">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-2xl border border-line bg-white px-4 py-3 text-sm text-navy">
            {notice}
          </p>
        ) : null}

        {relationship && draft ? (
          <>
            <header className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <MarketingStatusBadge status={relationship.status} />
                {relationship.relationshipType ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-navy">
                    {relationship.relationshipType}
                  </span>
                ) : null}
                {followUp === "overdue" || followUp === "due" ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-accent">
                    {followUp === "overdue" ? "Overdue" : "Due today"}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-3 font-display text-4xl uppercase leading-none tracking-wide sm:text-5xl">
                {relationship.organization || "Unnamed organization"}
              </h1>
              <p className="mt-3 text-sm leading-6 text-navy">{contactLine(relationship.contactName, relationship.roleTitle)}</p>
              <div className="mt-4">
                <MarketingTiming createdTime={relationship.createdTime} updatedAt={relationship.updatedAt} exact />
              </div>
              <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <div>
                  <dt className="sr-only">Location</dt>
                  <dd>{relationship.location || "No location"}</dd>
                </div>
                <div>
                  <dt className="sr-only">Next follow-up</dt>
                  <dd>{followUpLabel(relationship.nextFollowUp)}</dd>
                </div>
                <div>
                  <dt className="sr-only">Last contacted</dt>
                  <dd>{contactedLabel(relationship.lastContactedAt, relationship.createdTime)}</dd>
                </div>
              </dl>
              {callHref || mailHref || siteHref || mediaReportHref ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {callHref ? (
                    <ActionLink href={callHref} variant="primary">
                      Call
                    </ActionLink>
                  ) : null}
                  {mailHref ? (
                    <ActionLink href={mailHref} variant="navy">
                      Email
                    </ActionLink>
                  ) : null}
                  {siteHref ? (
                    <ActionLink href={siteHref} variant="ghost" external>
                      Website
                    </ActionLink>
                  ) : null}
                  {mediaReportHref ? (
                    <ActionLink href={mediaReportHref} variant="ghost" external>
                      Media options report
                    </ActionLink>
                  ) : null}
                </div>
              ) : null}
            </header>

            <Section eyebrow="History" title="Notes log">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void addNote();
                }}
              >
                <label htmlFor="relationship-note" className="text-sm font-semibold">
                  Add a note
                </label>
                <textarea
                  id="relationship-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  maxLength={4000}
                  placeholder="What was said, and what happens next"
                  className="mt-2 w-full rounded-xl border border-line px-3 py-2 text-base"
                />
                <p className="mt-1 text-xs leading-5 text-muted">
                  Saved at the top of the log in Eastern Time, and updates last contacted.
                </p>
                <Button type="submit" className="mt-2" disabled={busy || note.trim().length === 0}>
                  {pending === "note" ? "Adding" : "Add note"}
                </Button>
              </form>
              {entries.length === 0 ? (
                <p className="mt-5 text-sm text-muted">No notes yet.</p>
              ) : (
                <ol className="mt-5 grid gap-4">
                  {entries.map((entry) => (
                    <li key={entry.id} className="border-l-4 border-accent pl-4">
                      {entry.stamp ? (
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{entry.stamp}</p>
                      ) : null}
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{entry.text}</p>
                    </li>
                  ))}
                </ol>
              )}
              {relationship.lastContactedAt ? (
                <p className="mt-4 text-xs text-muted">Last contacted {formatDateTime(relationship.lastContactedAt)} ET</p>
              ) : null}
            </Section>

            <Section eyebrow="The record" title="Details">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveDetails();
                }}
              >
                <MarketingFields idPrefix="edit-relationship" draft={draft} onChange={setDraft} />
                <Button type="submit" className="mt-5" disabled={busy || draft.organization.trim().length === 0}>
                  {pending === "save" ? "Saving" : "Save changes"}
                </Button>
              </form>
            </Section>

            <section className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
              {confirmDelete ? (
                <div role="alertdialog" aria-labelledby="delete-relationship-title">
                  <h2 id="delete-relationship-title" className="font-display text-2xl uppercase tracking-wide">
                    Delete this relationship?
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                    This removes {relationship.organization || "this relationship"} and its notes log. Sales leads are not affected.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="button" onClick={() => void removeRelationship()} disabled={busy}>
                      {pending === "delete" ? "Deleting" : "Delete relationship"}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>
                      Keep it
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={busy}>
                  Delete relationship
                </Button>
              )}
            </section>
          </>
        ) : null}
      </main>
    </Shell>
  );
}
