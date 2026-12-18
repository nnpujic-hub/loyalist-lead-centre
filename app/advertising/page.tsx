import type { Metadata } from "next";

import { AdvertisingDesk } from "@/components/advertising-desk";
import { listAdvertising } from "@/lib/advertising";
import { requireSession } from "@/lib/require-session";

export const metadata: Metadata = {
  title: "Advertising",
};

export default async function AdvertisingPage() {
  await requireSession();
  const data = await listAdvertising();
  return <AdvertisingDesk initial={data} />;
}
