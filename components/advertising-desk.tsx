"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  advertisingPayload,
  AdvertisingFields,
  emptyAdvertisingDraft,
  toAdvertisingDraft,
  type AdvertisingDraft,
} from "@/components/advertising-form";
import { AdStatusBadge, PlatformBadge } from "@/components/advertising-badges";
import { Button } from "@/components/button";
import { Shell } from "@/components/shell";
import { ApiError, api } from "@/lib/api-client";
import { ALLOCATION_FOOTNOTES } from "@/lib/advertising-schedule";
import {
  advertisingKpis,
  inNovember2026Scope,
  scopedCostCents,
  summarizeAdvertising,
  type AdvertisingSummary,
  type SummaryPeriod,
} from "@/lib/advertising-summary";
import {
  AD_PLATFORMS,
  AD_STATUSES,
  type AdPlatform,
  type AdvertisingEntry,
  type AdvertisingListResponse,
  type AdvertisingResponse,
} from "@/lib/advertising-types";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";

function formatCents(cents: number): string {
  return formatMoney(cents / 100);
}

function matchesQuery(entry: AdvertisingEntry, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [
    entry.name,
    entry.platform,
    entry.channelDetail,
    entry.status,
    entry.dateLabel,
    entry.costNotes,
    entry.source,
    entry.notes,
    entry.costCad?.toString() ?? "",
  ]
    .join("\n")
    .toLowerCase()
    .includes(needle);
}

const STATUS_ORDER: Record<string, number> = { Active: 0, Paused: 1, Planned: 2, Completed: 3 };

function compareEntries(a: AdvertisingEntry, b: AdvertisingEntry): number {
  const rank = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
  if (rank !== 0) return rank;
  const aDate = a.startDate ?? a.endDate ?? "9999-99-99";
  const bDate = b.startDate ?? b.endDate ?? "9999-99-99";
  if (aDate !== bDate) return aDate < bDate ? -1 : 1;
  return a.name.localeCompare(b.name);
}

function Money({ cents }: { cents: number }) {
  if (cents === 0) return <span className="text-muted">—</span>;
  return <span className="tabular-nums">{formatCents(cents)}</span>;
}

export function AdvertisingDesk({ initial }: { initial: AdvertisingListResponse }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [granularity, setGranularity] = useState<"month" | "week">("month");
  const [platformFilter, setPlatformFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AdvertisingDraft>(emptyAdvertisingDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdvertisingEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setRefreshing(true);
    try {
      const next = await api<AdvertisingListResponse>("/api/advertising");
      setData(next);
      setError("");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not load advertising.");
    } finally {
      setRefreshing(false);
    }
  }

  const entries = data.entries;
  const kpis = useMemo(() => advertisingKpis(entries), [entries]);
  const summary = useMemo(() => summarizeAdvertising(entries, granularity), [entries, granularity]);
  const archiveCount = entries.filter((entry) => !inNovember2026Scope(entry)).length;
  const visible = entries
    .filter((entry) => (showArchive ? true : inNovember2026Scope(entry)))
    .filter((entry) => (platformFilter ? entry.platform === platformFilter : true))
    .filter((entry) => (statusFilter ? entry.status === statusFilter : true))
    .filter((entry) => matchesQuery(entry, query))
    .slice()
    .sort(compareEntries);
  const activeNames = entries.filter((entry) => inNovember2026Scope(entry) && entry.status === "Active").map((entry) => entry.name);

  function openCreate() {
    setEditingId(null);
    setDraft(emptyAdvertisingDraft());
    setFormError("");
    dialogRef.current?.showModal();
    window.setTimeout(() => document.getElementById("ad-form-name")?.focus(), 0);
  }

  function openEdit(entry: AdvertisingEntry) {
    setEditingId(entry.id);
    setDraft(toAdvertisingDraft(entry));
    setFormError("");
    dialogRef.current?.showModal();
    window.setTimeout(() => document.getElementById("ad-form-name")?.focus(), 0);
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  async function saveEntry() {
    setSaving(true);
    setFormError("");
    try {
      const path = editingId ? `/api/advertising/${editingId}` : "/api/advertising";
      await api<AdvertisingResponse>(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(advertisingPayload(draft)),
      });
      closeDialog();
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setFormError(caught instanceof Error ? caught.message : "Could not save that ad.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await api<{ ok: boolean }>(`/api/advertising/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      setOpenId(null);
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        router.push("/login");
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not delete that ad.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Shell demo={data.demo}>
      <main id="content" className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl uppercase tracking-wide sm:text-5xl">Advertising</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              Every Rural Building Solutions ad dollar from November 2026 on. Meta, Google Ads, print, and partner flights, including what is already spent, still running, or planned for 2027.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted" aria-live="polite">
              {refreshing ? "Refreshing" : `Updated ${formatDateTime(data.generatedAt)} ET`}
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-11 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-white"
            >
              Refresh
            </button>
            <Button type="button" onClick={openCreate}>
              + Log ad
            </Button>
          </div>
        </div>

        {data.demo ? (
          <p className="rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-6 text-navy">
            Demo data is on. Changes stay in this server session and are not written to Airtable.
          </p>
        ) : null}
        {data.notice ? (
          <p className="rounded-2xl border border-line bg-white px-4 py-3 text-sm leading-6 text-navy">{data.notice}</p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-2xl border border-accent bg-white px-4 py-3 text-sm text-accent-dark">
            {error}
          </p>
        ) : null}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="November 2026 onward">
          <Kpi label="Spent / active" value={formatCents(kpis.spentActiveCents)} detail="Nov 2026 on, pre-tax CAD" />
          <Kpi label="Planned (2027)" value={formatCents(kpis.plannedCents)} detail="Option B, trade shows at $13,000" />
          <Kpi label="Committed + planned" value={formatCents(kpis.totalCents)} detail="Spent, active, and planned" />
          <div className="rounded-2xl border border-line bg-white p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Active campaigns</p>
            <p className="mt-2 font-display text-3xl leading-none tabular-nums">{kpis.activeCount}</p>
            <p className="mt-2 text-sm text-navy">{activeNames.length > 0 ? activeNames.join(", ") : "None running"}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Active campaigns by platform">
              {AD_PLATFORMS.map((platform) => (
                <li key={platform}>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-2 py-1 text-[11px] font-semibold text-ink">
                    <PlatformBadge platform={platform} />
                    <span className="tabular-nums">{kpis.activeByPlatform[platform]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <SummaryPanel granularity={granularity} onGranularity={setGranularity} summary={summary} />

        <section className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-2xl uppercase tracking-wide">Ad log</h2>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showArchive}
                onChange={(event) => setShowArchive(event.target.checked)}
                className="size-4 accent-navy"
              />
              Show pre-Nov 2026 archive
              <span className="tabular-nums text-navy">{archiveCount}</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Filter by status">
            <FilterPill label="All" count={entries.filter((entry) => showArchive || inNovember2026Scope(entry)).length} pressed={statusFilter === ""} onClick={() => setStatusFilter("")} />
            {AD_STATUSES.map((status) => {
              const count = entries.filter((entry) => (showArchive || inNovember2026Scope(entry)) && entry.status === status).length;
              return (
                <FilterPill
                  key={status}
                  label={status}
                  count={count}
                  pressed={statusFilter === status}
                  onClick={() => setStatusFilter(statusFilter === status ? "" : status)}
                />
              );
            })}
          </div>

          <div className="grid gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_16rem] sm:p-4">
            <div>
              <label htmlFor="ad-search" className="text-xs font-semibold uppercase tracking-wide text-muted">
                Search
              </label>
              <input
                id="ad-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Campaign, publication, source, or note"
                className="mt-2 min-h-11 w-full rounded-xl border border-line px-3 text-base"
              />
            </div>
            <div>
              <label htmlFor="ad-platform" className="text-xs font-semibold uppercase tracking-wide text-muted">
                Platform
              </label>
              <select
                id="ad-platform"
                value={platformFilter}
                onChange={(event) => setPlatformFilter(event.target.value)}
                className="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base"
              >
                <option value="">All platforms</option>
                {AD_PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-sm text-muted">
            Showing {visible.length} of {showArchive ? entries.length : kpis.inScopeCount}. Filters apply to the log. The summary above stays on every Nov 2026+ dollar.
          </p>

          <LogTable
            entries={visible}
            openId={openId}
            onToggle={(id) => setOpenId(openId === id ? null : id)}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
          />
        </section>

        <details className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
          <summary className="cursor-pointer text-sm font-semibold text-navy">How these totals are calculated</summary>
          <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm leading-6 text-muted">
            {ALLOCATION_FOOTNOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          {data.reconciliationNotes.length > 0 ? (
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Source notes</p>
              <ul className="mt-2 grid list-disc gap-2 pl-5 text-sm leading-6 text-navy">
                {data.reconciliationNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </details>
      </main>

      <dialog
        ref={dialogRef}
        aria-labelledby="ad-form-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-white p-5 text-left text-ink shadow-xl backdrop:bg-ink/40 sm:p-6"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveEntry();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">Advertising</p>
              <h2 id="ad-form-title" className="mt-1 font-display text-3xl uppercase tracking-wide">
                {editingId ? "Edit ad" : "Log an ad"}
              </h2>
            </div>
            <button type="button" onClick={closeDialog} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper">
              Close
            </button>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">Pre-tax CAD. This writes to the Advertising table only.</p>
          {formError ? (
            <p role="alert" className="mt-4 rounded-2xl border border-accent bg-white px-4 py-3 text-sm text-accent-dark">
              {formError}
            </p>
          ) : null}
          <div className="mt-5">
            <AdvertisingFields idPrefix="ad-form" draft={draft} onChange={setDraft} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="submit" disabled={saving || draft.name.trim().length === 0 || draft.platform === ""}>
              {saving ? "Saving" : editingId ? "Save changes" : "Save ad"}
            </Button>
            <Button type="button" variant="ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      </dialog>

      {deleteTarget ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-ink/40 px-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-ad-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-5 text-left text-ink shadow-xl"
          >
            <h2 id="delete-ad-title" className="font-display text-2xl uppercase tracking-wide">
              Delete this ad?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              This removes {deleteTarget.name} from the advertising log. Sales leads are not affected.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={() => void removeEntry()} disabled={deleting}>
                {deleting ? "Deleting" : "Delete ad"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Keep it
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl leading-none tabular-nums">{value}</p>
      <p className="mt-2 text-sm text-navy">{detail}</p>
    </div>
  );
}

function FilterPill({ label, count, pressed, onClick }: { label: string; count: number; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${pressed ? "border-ink bg-ink text-white" : "border-line bg-white text-navy"}`}
    >
      {label}
      <span className={pressed ? "text-white/80" : "text-muted"}>{count}</span>
    </button>
  );
}

function SummaryPanel({
  granularity,
  onGranularity,
  summary,
}: {
  granularity: "month" | "week";
  onGranularity: (next: "month" | "week") => void;
  summary: AdvertisingSummary;
}) {
  const rows = summary.unscheduled ? [...summary.periods, summary.unscheduled] : summary.periods;
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl uppercase tracking-wide">By platform</h2>
          <p className="mt-1 text-sm text-muted">Spent and active dollars beside planned dollars. Row and column totals are pre-tax CAD.</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Summary period">
          {(["month", "week"] as const).map((option) => {
            const active = granularity === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => onGranularity(option)}
                className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${active ? "bg-ink text-white" : "border border-line bg-white text-ink"}`}
              >
                {option === "month" ? "Monthly" : "Weekly"}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-4 max-h-[32rem] overflow-auto">
        <table className="w-full min-w-[68rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            {granularity === "month" ? "Monthly" : "Weekly"} advertising totals by platform from November 2026
          </caption>
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
              <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">
                {granularity === "month" ? "Month" : "Week"}
              </th>
              {AD_PLATFORMS.map((platform) => (
                <th key={platform} scope="colgroup" colSpan={2} className="px-2 py-2 text-center font-semibold">
                  <PlatformBadge platform={platform} />
                </th>
              ))}
              <th scope="colgroup" colSpan={3} className="px-2 py-2 text-center font-semibold text-ink">
                Total
              </th>
            </tr>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
              {AD_PLATFORMS.flatMap((platform) => [
                <th key={`${platform}-spent`} scope="col" className="px-2 py-2 text-right font-semibold">
                  Spent / active
                </th>,
                <th key={`${platform}-planned`} scope="col" className="px-2 py-2 text-right font-semibold">
                  Planned
                </th>,
              ])}
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Spent / active
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Planned
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((period) => (
              <SummaryRow key={period.key} period={period} emphasize={false} />
            ))}
          </tbody>
          <tfoot>
            <SummaryRow period={summary.totals} emphasize />
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function SummaryRow({ period, emphasize }: { period: SummaryPeriod; emphasize: boolean }) {
  const Tag = emphasize ? "th" : "td";
  return (
    <tr className={emphasize ? "border-t-2 border-ink font-semibold" : "border-t border-line"}>
      <Tag scope={emphasize ? "row" : undefined} className="px-2 py-2 text-left">
        {period.label}
      </Tag>
      {AD_PLATFORMS.map((platform) => (
        <PlatformCells key={platform} platform={platform} period={period} />
      ))}
      <td className="px-2 py-2 text-right">
        <Money cents={period.spentActiveCents} />
      </td>
      <td className="px-2 py-2 text-right">
        <Money cents={period.plannedCents} />
      </td>
      <td className="px-2 py-2 text-right">
        <Money cents={period.totalCents} />
      </td>
    </tr>
  );
}

function PlatformCells({ period, platform }: { period: SummaryPeriod; platform: AdPlatform }) {
  const split = period.platforms[platform];
  return (
    <>
      <td className="px-2 py-2 text-right">
        <Money cents={split.spentActiveCents} />
      </td>
      <td className="px-2 py-2 text-right">
        <Money cents={split.plannedCents} />
      </td>
    </>
  );
}

function LogTable({
  entries,
  openId,
  onToggle,
  onEdit,
  onDelete,
}: {
  entries: AdvertisingEntry[];
  openId: string | null;
  onToggle: (id: string) => void;
  onEdit: (entry: AdvertisingEntry) => void;
  onDelete: (entry: AdvertisingEntry) => void;
}) {
  if (entries.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        No ads match this view.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-sm">
      <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
        <caption className="sr-only">Advertising log</caption>
        <thead>
          <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
            <th scope="col" className="px-4 py-3 font-semibold">
              Platform
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Ad / campaign
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Dates
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Status
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Cost (CAD)
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const open = openId === entry.id;
            const full = entry.costCad;
            const scoped = scopedCostCents(entry);
            const inScope = inNovember2026Scope(entry);
            const showShare = full != null && scoped != null && inScope && Math.round(full * 100) !== scoped;
            return (
              <tr key={entry.id} className="border-t border-line align-top">
                <td className="px-4 py-3">
                  <PlatformBadge platform={entry.platform} />
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold">{entry.name}</p>
                  {entry.channelDetail ? <p className="mt-1 max-w-md text-sm leading-5 text-muted">{entry.channelDetail}</p> : null}
                  {!inScope ? <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Pre-Nov 2026</p> : null}
                </td>
                <td className="px-4 py-3">
                  <p>{entry.dateLabel || "No date label"}</p>
                  <p className="mt-1 text-xs text-muted">
                    {entry.startDate ? formatDate(entry.startDate) : "No start"} – {entry.endDate ? formatDate(entry.endDate) : "No end"}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <AdStatusBadge status={entry.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <p className="font-semibold tabular-nums">{formatMoney(full)}</p>
                  {showShare && scoped != null ? <p className="mt-1 text-xs text-muted">Nov 2026+ share {formatCents(scoped)}</p> : null}
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => onToggle(entry.id)}
                    className="mt-1 text-xs font-semibold text-navy hover:underline"
                  >
                    {open ? "Hide cost notes" : "Cost notes"}
                  </button>
                  {open ? (
                    <div className="mt-2 max-w-sm text-left text-xs leading-5 text-navy">
                      {entry.costNotes ? <p>{entry.costNotes}</p> : <p className="text-muted">No cost notes.</p>}
                      {entry.source ? <p className="mt-2 text-muted">Source: {entry.source}</p> : null}
                      {entry.notes ? <p className="mt-2">{entry.notes}</p> : null}
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <button type="button" onClick={() => onEdit(entry)} className="min-h-11 px-1 text-sm font-semibold text-navy hover:underline">
                      Edit
                    </button>
                    <button type="button" onClick={() => onDelete(entry)} className="min-h-11 px-1 text-sm font-semibold text-accent hover:underline">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
