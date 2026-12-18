import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { PrintButton } from "@/components/print-button";
import { requireSession } from "@/lib/require-session";

export const metadata: Metadata = {
  title: "Lead flow",
};

export default async function HelpDiagramPage() {
  await requireSession();

  return (
    <main id="content" className="min-h-dvh bg-[#f8fafc]">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-2 print:hidden">
        <Link href="/help" className="inline-flex min-h-11 items-center text-sm font-semibold text-navy">
          Back to Help
        </Link>
        <PrintButton />
      </div>
      <h1 className="sr-only">From lead sources to accurate reporting</h1>
      <Image
        src="/rbs-lead-centre-flowchart.svg"
        alt="Flow of the Lead Centre. Meta Ads, Google Ads, the RBS website, and Jotform feed the intake hub as Unread. The team reaches out, updates status, and adds notes. Reporting then shows volume by channel, speed-to-lead, quality, and marketing ROI."
        width={1920}
        height={1080}
        unoptimized
        priority
        sizes="100vw"
        className="mx-auto h-auto w-full max-w-[1920px]"
      />
    </main>
  );
}
