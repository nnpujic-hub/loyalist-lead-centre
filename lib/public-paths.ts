/** Paths that do not require a sales-desk session. Each webhook still checks its own secret. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/webhooks/new-lead-notify" ||
    pathname === "/api/webhooks/jotform"
  );
}
