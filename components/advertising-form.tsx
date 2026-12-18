import type { ReactNode } from "react";

import { AD_PLATFORMS, AD_STATUSES, type AdvertisingEntry } from "@/lib/advertising-types";

const controlClass = "min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base text-ink";

export type AdvertisingDraft = {
  name: string;
  platform: string;
  channelDetail: string;
  status: string;
  startDate: string;
  endDate: string;
  dateLabel: string;
  costCad: string;
  costNotes: string;
  source: string;
  notes: string;
};

export function emptyAdvertisingDraft(): AdvertisingDraft {
  return {
    name: "",
    platform: "",
    channelDetail: "",
    status: "Planned",
    startDate: "",
    endDate: "",
    dateLabel: "",
    costCad: "",
    costNotes: "",
    source: "",
    notes: "",
  };
}

export function toAdvertisingDraft(entry: AdvertisingEntry): AdvertisingDraft {
  return {
    name: entry.name,
    platform: entry.platform,
    channelDetail: entry.channelDetail,
    status: entry.status,
    startDate: entry.startDate ?? "",
    endDate: entry.endDate ?? "",
    dateLabel: entry.dateLabel,
    costCad: entry.costCad == null ? "" : String(entry.costCad),
    costNotes: entry.costNotes,
    source: entry.source,
    notes: entry.notes,
  };
}

export function advertisingPayload(draft: AdvertisingDraft) {
  return {
    name: draft.name,
    platform: draft.platform,
    channelDetail: draft.channelDetail,
    status: draft.status,
    startDate: draft.startDate || null,
    endDate: draft.endDate || null,
    dateLabel: draft.dateLabel,
    costCad: draft.costCad.trim() === "" ? null : Number(draft.costCad),
    costNotes: draft.costNotes,
    source: draft.source,
    notes: draft.notes,
  };
}

function Field({
  id,
  label,
  hint,
  className = "",
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {hint ? <p className="mt-1 text-xs leading-5 text-muted">{hint}</p> : null}
    </div>
  );
}

export function AdvertisingFields({
  idPrefix,
  draft,
  onChange,
}: {
  idPrefix: string;
  draft: AdvertisingDraft;
  onChange: (next: AdvertisingDraft) => void;
}) {
  const fieldId = (name: string) => `${idPrefix}-${name}`;
  function update<K extends keyof AdvertisingDraft>(key: K, value: AdvertisingDraft[K]) {
    onChange({ ...draft, [key]: value });
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={fieldId("name")} label="Ad / campaign name" className="sm:col-span-2">
        <input
          id={fieldId("name")}
          value={draft.name}
          onChange={(event) => update("name", event.target.value)}
          className={controlClass}
          required
        />
      </Field>
      <Field id={fieldId("platform")} label="Platform">
        <select
          id={fieldId("platform")}
          value={draft.platform}
          onChange={(event) => update("platform", event.target.value)}
          className={controlClass}
          required
        >
          <option value="">Choose platform</option>
          {AD_PLATFORMS.map((platform) => (
            <option key={platform} value={platform}>
              {platform}
            </option>
          ))}
        </select>
      </Field>
      <Field id={fieldId("status")} label="Status">
        <select
          id={fieldId("status")}
          value={draft.status}
          onChange={(event) => update("status", event.target.value)}
          className={controlClass}
        >
          {AD_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </Field>
      <Field id={fieldId("start")} label="Start date">
        <input
          id={fieldId("start")}
          type="date"
          value={draft.startDate}
          onChange={(event) => update("startDate", event.target.value)}
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("end")} label="End date">
        <input
          id={fieldId("end")}
          type="date"
          value={draft.endDate}
          onChange={(event) => update("endDate", event.target.value)}
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("date-label")} label="Date label" className="sm:col-span-2" hint="How the flight should read, for example “Apr–Jun & Oct–Dec 2027”.">
        <input
          id={fieldId("date-label")}
          value={draft.dateLabel}
          onChange={(event) => update("dateLabel", event.target.value)}
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("cost")} label="Cost (CAD)" hint="Pre-tax. Leave blank when the amount is not known yet.">
        <input
          id={fieldId("cost")}
          inputMode="decimal"
          value={draft.costCad}
          onChange={(event) => update("costCad", event.target.value)}
          className={controlClass}
          placeholder="0.00"
        />
      </Field>
      <Field id={fieldId("source")} label="Source">
        <input
          id={fieldId("source")}
          value={draft.source}
          onChange={(event) => update("source", event.target.value)}
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("channel")} label="Channel / publication detail" className="sm:col-span-2">
        <textarea
          id={fieldId("channel")}
          value={draft.channelDetail}
          onChange={(event) => update("channelDetail", event.target.value)}
          rows={3}
          className={`${controlClass} py-2`}
        />
      </Field>
      <Field id={fieldId("cost-notes")} label="Cost notes" className="sm:col-span-2">
        <textarea
          id={fieldId("cost-notes")}
          value={draft.costNotes}
          onChange={(event) => update("costNotes", event.target.value)}
          rows={3}
          className={`${controlClass} py-2`}
        />
      </Field>
      <Field id={fieldId("notes")} label="Notes" className="sm:col-span-2">
        <textarea
          id={fieldId("notes")}
          value={draft.notes}
          onChange={(event) => update("notes", event.target.value)}
          rows={3}
          className={`${controlClass} py-2`}
        />
      </Field>
    </div>
  );
}
