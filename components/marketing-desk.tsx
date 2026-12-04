"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/button";
import { draftPayload, emptyDraft, MarketingFields, type MarketingDraft } from "@/components/marketing-form";
import { MarketingStatusBadge } from "@/components/marketing-status-badge";
import { MarketingTiming } from "@/components/marketing-timing";
import { Shell } from "@/components/shell";
import { ApiError, api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { RELATIONSHIP_STATUSES, RELATIONSHIP_TYPES, type MarketingListResponse, type MarketingRelationship, type MarketingResponse } from "@/lib/marketing-types";
import {
  MEDIA_OPTIONS_REPORT,
  contactLine,
  contactedLabel,
  followUpLabel,
  followUpState,
  matchesMarketingQuery,
  reportHref,
} from "@/lib/marketing-view";

const STATUS_FILTERS = [
  { id: "", label: "All" },
  ...RELATIONSHIP_STATUSES.map((status) => ({ id: status, label: status })),
];

function FollowUpFlag({ date }: { date: string | null }) {
  const state = followUpState(date);
  if (state !== "overdue" && state !== "due") return null;
  return (
    <span className="text-[11px] font-semibold uppercase tracking-wide text-accent">
      {state === "overdue" ? "Overdue" : "Due today"}
    </span>
  );
}

export function MarketingDesk() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<MarketingListResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<MarketingDraft>(emptyDraft);
  const [initialNote, setInitialNote] = useState("");
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await api<MarketingListResponse>("/api/marketing");
      setData(next);
      setError("");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not load marketing relationships.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(initial);
  }, [load]);

  function openDialog() {
    setDraft(emptyDraft());
    setInitialNote("");
    setFormError("");
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    window.setTimeout(() => {
      document.getElementById("new-relationship-organization")?.focus();
    }, 0);
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  async function createRelationship() {
    setCreating(true);
    setFormError("");
    try {
      const payload = await api<MarketingResponse>("/api/marketing", {
        method: "POST",
        body: JSON.stringify(draftPayload(draft, initialNote)),
      });
      closeDialog();
      router.push(`/marketing/${payload.relationship.id}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setFormError(caught instanceof Error ? caught.message : "Could not save that relationship.");
    } finally {
      setCreating(false);
    }
  }

  const relationships = data?.relationships ?? [];
  const counts = new Map<string, number>(STATUS_FILTERS.map((item) => [item.id, 0]));
  counts.set("", relationships.length);
  for (const item of relationships) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }

  const visible = relationships.filter((item) => {
    if (!matchesMarketingQuery(item, query)) return false;
    if (typeFilter && item.relationshipType !== typeFilter) return false;
    if (statusFilter && item.status !== statusFilter) return false;
    return true;
  });

  const emptyMessage =
    relationships.length === 0
      ? "No marketing relationships yet. Add the first partner, supplier, or community contact."
      : "No relationships match this view.";

  return (
    <Shell demo={data?.demo ?? false}>
      <main id="content" className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl uppercase tracking-wide sm:text-5xl">Marketing Relationships</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
              Partners, suppliers, and community contacts. This list is separate from the sales leads.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted" aria-live="polite">
              {data ? `Updated ${formatDateTime(data.generatedAt)} ET` : "Loading relationships"}
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-11 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-white"
            >
              Refresh
            </button>
            <Button type="button" onClick={openDialog}>
              + New Relationship
            </Button>
          </div>
        </div>

        <MediaOptionsBanner />

        {data?.demo ? (
          <p className="rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-6 text-navy">
            Demo data is on. These are sample relationships, and nothing is written to Airtable.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-2xl border border-accent bg-white px-4 py-3 text-sm text-accent-dark">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Filter by status">
          {STATUS_FILTERS.map((item) => {
            const active = statusFilter === item.id;
            const count = item.id === "" ? relationships.length : (counts.get(item.id) ?? 0);
            return (
              <button
                key={item.id || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(active && item.id !== "" ? "" : item.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${active ? "border-ink bg-ink text-white" : "border-line bg-white text-navy"}`}
              >
                {item.label}
                <span className={active ? "text-white/80" : "text-muted"}>{loading ? "–" : count}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_16rem] sm:p-4">
          <div>
            <label htmlFor="relationship-search" className="text-xs font-semibold uppercase tracking-wide text-muted">
              Search
            </label>
            <input
              id="relationship-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Organization, contact, location, or summary"
              className="mt-2 min-h-11 w-full rounded-xl border border-line px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="relationship-type" className="text-xs font-semibold uppercase tracking-wide text-muted">
              Relationship type
            </label>
            <select
              id="relationship-type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base"
            >
              <option value="">All types</option>
              {RELATIONSHIP_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-sm text-muted">
          Showing {visible.length} of {relationships.length}
        </p>

        {loading ? (
          <div className="grid gap-3">
            <div className="h-28 animate-pulse rounded-2xl bg-white" />
            <div className="h-28 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
            {emptyMessage}
          </p>
        ) : (
          <ul className="grid gap-3">
            {visible.map((item) => (
              <RelationshipCard key={item.id} item={item} />
            ))}
          </ul>
        )}
      </main>

      <dialog
        ref={dialogRef}
        aria-labelledby="new-relationship-title"
        className="m-auto w-[min(42rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line bg-white p-5 text-left text-ink shadow-xl backdrop:bg-ink/40 sm:p-6"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        onClose={() => {
          setDraft(emptyDraft());
          setInitialNote("");
          setFormError("");
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void createRelationship();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">Marketing</p>
              <h2 id="new-relationship-title" className="mt-1 font-display text-3xl uppercase tracking-wide">
                New relationship
              </h2>
            </div>
            <button
              type="button"
              onClick={closeDialog}
              className="min-h-11 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
            >
              Close
            </button>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            Add a partner, supplier, or community contact. It stays off the sales lead list.
          </p>
          {formError ? (
            <p role="alert" className="mt-4 rounded-2xl border border-accent bg-white px-4 py-3 text-sm text-accent-dark">
              {formError}
            </p>
          ) : null}
          <div className="mt-5">
            <MarketingFields
              idPrefix="new-relationship"
              draft={draft}
              onChange={setDraft}
              initialNote={initialNote}
              onInitialNoteChange={setInitialNote}
            />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="submit" disabled={creating || draft.organization.trim().length === 0}>
              {creating ? "Saving" : "Save relationship"}
            </Button>
            <Button type="button" variant="ghost" onClick={closeDialog} disabled={creating}>
              Cancel
            </Button>
          </div>
        </form>
      </dialog>
    </Shell>
  );
}

function MediaOptionsBanner() {
  return (
    <a
      href={MEDIA_OPTIONS_REPORT.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-3 rounded-2xl border-l-4 border-accent bg-ink p-4 text-white shadow-sm transition hover:bg-ink/90 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <span>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
          Media planning report
        </span>
        <span className="mt-1 block font-display text-2xl uppercase leading-tight tracking-wide sm:text-3xl">
          {MEDIA_OPTIONS_REPORT.title}
        </span>
        <span className="mt-1 block text-sm leading-6 text-white/80">
          Reach, rates, and the 2027 schedule for each outlet, in one place.
        </span>
      </span>
      <span className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white group-hover:bg-accent-dark sm:self-center">
        Open report
        <span className="sr-only"> (opens in a new tab)</span>
        <span aria-hidden="true" className="ml-2">
          ↗
        </span>
      </span>
    </a>
  );
}

function RelationshipCard({ item }: { item: MarketingRelationship }) {
  const report = reportHref(item.mediaOptionsReport);
  return (
    <li className="rounded-2xl border border-line bg-white shadow-sm transition hover:border-navy">
      <Link href={`/marketing/${item.id}`} className={`block rounded-2xl p-4 ${report ? "pb-2" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          <MarketingStatusBadge status={item.status} />
          {item.relationshipType ? (
            <span className="text-[11px] font-semibold uppercase tracking-wide text-navy">{item.relationshipType}</span>
          ) : null}
          <FollowUpFlag date={item.nextFollowUp} />
        </div>
        <h2 className="mt-2 font-display text-2xl uppercase tracking-wide">{item.organization || "Unnamed organization"}</h2>
        <p className="mt-1 text-sm text-navy">{contactLine(item.contactName, item.roleTitle)}</p>
        {item.summary ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink">{item.summary}</p> : null}
        <div className="mt-3">
          <MarketingTiming createdTime={item.createdTime} updatedAt={item.updatedAt} />
        </div>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <div>
            <dt className="sr-only">Location</dt>
            <dd>{item.location || "No location"}</dd>
          </div>
          <div>
            <dt className="sr-only">Next follow-up</dt>
            <dd>{followUpLabel(item.nextFollowUp)}</dd>
          </div>
          <div>
            <dt className="sr-only">Last contacted</dt>
            <dd>{contactedLabel(item.lastContactedAt, item.createdTime)}</dd>
          </div>
        </dl>
      </Link>
      {report ? (
        <div className="px-4 pb-4">
          <a
            href={report}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:text-accent-dark hover:underline"
          >
            Media options report
            <span className="sr-only"> for {item.organization || "this organization"} (opens in a new tab)</span>
            <span aria-hidden="true" className="ml-1">
              ↗
            </span>
          </a>
        </div>
      ) : null}
    </li>
  );
}
