const platformStyles: Record<string, string> = {
  Meta: "bg-navy text-white",
  "Google Ads": "bg-accent text-white",
  Print: "bg-ink text-white",
  Partner: "bg-success text-white",
};

const statusStyles: Record<string, string> = {
  Active: "bg-success text-white",
  Planned: "bg-navy text-white",
  Completed: "bg-paper text-ink ring-1 ring-inset ring-line",
  Paused: "bg-white text-accent ring-1 ring-inset ring-accent",
};

export function PlatformBadge({ platform }: { platform: string }) {
  const tone = platformStyles[platform] ?? "border border-line bg-white text-ink";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${tone}`}>
      {platform}
    </span>
  );
}

export function AdStatusBadge({ status }: { status: string }) {
  const tone = statusStyles[status] ?? "border border-line bg-white text-ink";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${tone}`}>
      {status || "No status"}
    </span>
  );
}
