import type { Metadata } from "next";

import { MarketingDesk } from "@/components/marketing-desk";

export const metadata: Metadata = {
  title: "Marketing Relationships",
};

export default function MarketingPage() {
  return <MarketingDesk />;
}
