const styles: Record<string, string> = {
  Prospect: "bg-navy text-white",
  "Outreach Sent": "bg-white text-accent ring-1 ring-inset ring-accent",
  "In Discussion": "bg-white text-navy ring-1 ring-inset ring-navy",
  "Active Partner": "bg-success text-white",
  "On Hold": "bg-muted text-white",
  Inactive: "bg-ink text-white",
};

export function MarketingStatusBadge({ status }: { status: string }) {
  const tone = styles[status] ?? "border border-line bg-white text-ink";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${tone}`}>
      {status || "No status"}
    </span>
  );
}
