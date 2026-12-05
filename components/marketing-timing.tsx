import { recordTiming } from "@/lib/marketing-view";

export function MarketingTiming({
  createdTime,
  updatedAt,
  exact = false,
}: {
  createdTime: string | null;
  updatedAt: string | null;
  exact?: boolean;
}) {
  const timing = recordTiming({ createdTime, updatedAt });
  const updatedValue = updatedAt || createdTime;

  if (exact) {
    return (
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Created</dt>
          <dd className="mt-1 text-sm">
            <time dateTime={createdTime ?? undefined}>{timing.createdExact}</time>
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Last updated</dt>
          <dd className="mt-1 text-sm">
            <time dateTime={updatedValue ?? undefined}>{timing.updatedExact}</time>
          </dd>
        </div>
      </dl>
    );
  }

  return (
    <p className="text-sm text-muted" title={timing.exact}>
      <time dateTime={createdTime ?? undefined}>Created {timing.createdDay}</time>
      <span aria-hidden="true"> · </span>
      <time dateTime={updatedValue ?? undefined}>Updated {timing.updatedWhen}</time>
    </p>
  );
}
