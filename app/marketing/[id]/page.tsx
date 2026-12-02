import type { Metadata } from "next";

import { MarketingDetail } from "@/components/marketing-detail";

export const metadata: Metadata = {
  title: "Relationship",
};

export default async function MarketingRelationshipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MarketingDetail id={id} />;
}
