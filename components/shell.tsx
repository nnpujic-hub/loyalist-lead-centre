"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/brand-mark";

export function Shell({ demo = false, children }: { demo?: boolean; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const marketing = pathname.startsWith("/marketing");
  const advertising = pathname.startsWith("/advertising");
  const help = pathname.startsWith("/help");
  const section = help ? "Help" : advertising ? "Advertising" : marketing ? "Marketing" : "Sales desk";

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 print:hidden">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-white print:hidden">
        <div className="h-1.5 bg-black" />
        <div className="h-1 bg-accent" />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-12 w-auto sm:h-20" />
            <span className="hidden min-w-0 sm:block">
              <span className="block font-display text-xl uppercase leading-none tracking-wide text-ink">
                Lead Centre
              </span>
              <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">
                {section}
              </span>
            </span>
          </Link>
          <nav
            className="order-last flex w-full items-center gap-1 overflow-x-auto sm:order-none sm:ml-auto sm:w-auto"
            aria-label="Sections"
          >
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-2 text-sm font-semibold sm:px-3 ${pathname === "/" ? "bg-ink text-white" : "text-navy hover:bg-paper"}`}
            >
              Leads
            </Link>
            <Link
              href="/marketing"
              aria-current={marketing ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-2 text-sm font-semibold sm:px-3 ${marketing ? "bg-ink text-white" : "text-navy hover:bg-paper"}`}
            >
              Marketing
            </Link>
            <Link
              href="/advertising"
              aria-current={advertising ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-2 text-sm font-semibold sm:px-3 ${advertising ? "bg-ink text-white" : "text-navy hover:bg-paper"}`}
            >
              Advertising
            </Link>
            <Link
              href="/reports"
              aria-current={pathname.startsWith("/reports") ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-2 text-sm font-semibold sm:px-3 ${pathname.startsWith("/reports") ? "bg-ink text-white" : "text-navy hover:bg-paper"}`}
            >
              Reports
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:order-3 sm:ml-0 sm:gap-3">
            <Link
              href="/help"
              aria-current={help ? "page" : undefined}
              className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-sm font-semibold sm:px-3 ${
                help
                  ? "border-accent bg-accent text-white"
                  : "border-accent bg-white text-accent hover:bg-accent hover:text-white"
              }`}
            >
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-current text-xs font-bold leading-none"
              >
                ?
              </span>
              <span className="sr-only sm:not-sr-only">Help</span>
            </Link>
            {demo ? (
              <span className="rounded-full bg-paper px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent">
                Demo
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => void signOut()}
              className="min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-semibold text-navy hover:bg-paper sm:px-3"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      {children}
      <footer className="mx-auto max-w-6xl px-4 py-8 text-xs leading-5 text-muted print:hidden">
        <p>Rural Building Solutions, a Loyalist Homes Group company. Times shown in Eastern Time (America/Toronto).</p>
        <p className="mt-1">
          {advertising
            ? "Ad spend from November 2026 on stays in this log. Sales leads are not changed."
            : marketing
              ? "Partner notes stay on the relationship so the next person can pick it up."
              : "Calls, messages, and notes stay on the lead so the next person can pick it up."}
        </p>
      </footer>
    </div>
  );
}
