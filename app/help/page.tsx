import type { Metadata } from "next";

import { HelpGuide } from "@/components/help-guide";
import { Shell } from "@/components/shell";
import { isDemoMode } from "@/lib/leads";
import { requireSession } from "@/lib/require-session";

export const metadata: Metadata = {
  title: "Help",
};

export default async function HelpPage() {
  await requireSession();

  return (
    <Shell demo={isDemoMode()}>
      <HelpGuide />
    </Shell>
  );
}
