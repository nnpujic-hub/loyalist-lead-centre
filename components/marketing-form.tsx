import type { ReactNode } from "react";

import {
  isRelationshipStatus,
  isRelationshipType,
  RELATIONSHIP_STATUSES,
  RELATIONSHIP_TYPES,
  type MarketingRelationship,
} from "@/lib/marketing-types";

export const controlClass = "min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base text-ink";

export type MarketingDraft = {
  organization: string;
  contactName: string;
  roleTitle: string;
  relationshipType: string;
  status: string;
  phone: string;
  email: string;
  website: string;
  location: string;
  nextFollowUp: string;
  summary: string;
};

export function emptyDraft(): MarketingDraft {
  return {
    organization: "",
    contactName: "",
    roleTitle: "",
    relationshipType: "",
    status: "Prospect",
    phone: "",
    email: "",
    website: "",
    location: "",
    nextFollowUp: "",
    summary: "",
  };
}

export function toDraft(item: MarketingRelationship): MarketingDraft {
  return {
    organization: item.organization,
    contactName: item.contactName,
    roleTitle: item.roleTitle,
    relationshipType: item.relationshipType,
    status: item.status || "Prospect",
    phone: item.phone,
    email: item.email,
    website: item.website,
    location: item.location,
    nextFollowUp: item.nextFollowUp ?? "",
    summary: item.summary,
  };
}

export function draftPayload(draft: MarketingDraft, initialNote?: string) {
  return {
    organization: draft.organization,
    contactName: draft.contactName,
    roleTitle: draft.roleTitle,
    relationshipType: draft.relationshipType,
    status: draft.status,
    phone: draft.phone,
    email: draft.email,
    website: draft.website,
    location: draft.location,
    nextFollowUp: draft.nextFollowUp || null,
    summary: draft.summary,
    ...(initialNote === undefined ? {} : { initialNote }),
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

export function MarketingFields({
  idPrefix,
  draft,
  onChange,
  initialNote,
  onInitialNoteChange,
}: {
  idPrefix: string;
  draft: MarketingDraft;
  onChange: (next: MarketingDraft) => void;
  initialNote?: string;
  onInitialNoteChange?: (value: string) => void;
}) {
  const fieldId = (name: string) => `${idPrefix}-${name}`;
  function update<K extends keyof MarketingDraft>(key: K, value: MarketingDraft[K]) {
    onChange({ ...draft, [key]: value });
  }

  const statuses =
    draft.status && !isRelationshipStatus(draft.status)
      ? [draft.status, ...RELATIONSHIP_STATUSES]
      : [...RELATIONSHIP_STATUSES];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={fieldId("organization")} label="Organization" hint="Required." className="sm:col-span-2">
        <input
          id={fieldId("organization")}
          value={draft.organization}
          onChange={(event) => update("organization", event.target.value)}
          required
          maxLength={180}
          autoComplete="organization"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("contact")} label="Contact name" hint="Primary point of contact.">
        <input
          id={fieldId("contact")}
          value={draft.contactName}
          onChange={(event) => update("contactName", event.target.value)}
          maxLength={120}
          autoComplete="name"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("role")} label="Role / title">
        <input
          id={fieldId("role")}
          value={draft.roleTitle}
          onChange={(event) => update("roleTitle", event.target.value)}
          maxLength={120}
          autoComplete="organization-title"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("type")} label="Relationship type">
        <select
          id={fieldId("type")}
          value={draft.relationshipType}
          onChange={(event) => update("relationshipType", event.target.value)}
          className={controlClass}
        >
          <option value="">Select a type</option>
          {RELATIONSHIP_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
          {draft.relationshipType && !isRelationshipType(draft.relationshipType) ? (
            <option value={draft.relationshipType}>{draft.relationshipType}</option>
          ) : null}
        </select>
      </Field>
      <Field id={fieldId("status")} label="Status">
        <select
          id={fieldId("status")}
          value={draft.status}
          onChange={(event) => update("status", event.target.value)}
          className={controlClass}
        >
          {statuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </Field>
      <Field id={fieldId("phone")} label="Phone">
        <input
          id={fieldId("phone")}
          value={draft.phone}
          onChange={(event) => update("phone", event.target.value)}
          maxLength={40}
          type="tel"
          autoComplete="tel"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("email")} label="Email">
        <input
          id={fieldId("email")}
          value={draft.email}
          onChange={(event) => update("email", event.target.value)}
          maxLength={200}
          type="email"
          autoComplete="email"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("website")} label="Website / social" className="sm:col-span-2">
        <input
          id={fieldId("website")}
          value={draft.website}
          onChange={(event) => update("website", event.target.value)}
          maxLength={500}
          type="text"
          inputMode="url"
          autoComplete="url"
          placeholder="https://"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("location")} label="Location">
        <input
          id={fieldId("location")}
          value={draft.location}
          onChange={(event) => update("location", event.target.value)}
          maxLength={180}
          autoComplete="address-level2"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("follow-up")} label="Next follow-up">
        <input
          id={fieldId("follow-up")}
          value={draft.nextFollowUp}
          onChange={(event) => update("nextFollowUp", event.target.value)}
          type="date"
          className={controlClass}
        />
      </Field>
      <Field id={fieldId("summary")} label="Summary" className="sm:col-span-2">
        <textarea
          id={fieldId("summary")}
          value={draft.summary}
          onChange={(event) => update("summary", event.target.value)}
          maxLength={10000}
          rows={4}
          className="w-full rounded-xl border border-line px-3 py-2 text-base text-ink"
        />
      </Field>
      {onInitialNoteChange ? (
        <Field
          id={fieldId("note")}
          label="Initial note"
          hint="Optional. Saved at the top of the notes log with an Eastern Time stamp, and marks the relationship as contacted."
          className="sm:col-span-2"
        >
          <textarea
            id={fieldId("note")}
            value={initialNote ?? ""}
            onChange={(event) => onInitialNoteChange(event.target.value)}
            maxLength={4000}
            rows={3}
            placeholder="What you said, and what happens next"
            className="w-full rounded-xl border border-line px-3 py-2 text-base text-ink"
          />
        </Field>
      ) : null}
    </div>
  );
}
