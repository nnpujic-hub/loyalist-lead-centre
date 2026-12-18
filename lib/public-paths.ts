/** Paths that do not require a sales-desk session. The notify route still checks CRON_SECRET. */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/api/auth/login" || pathname === "/api/webhooks/new-lead-notify";
}
