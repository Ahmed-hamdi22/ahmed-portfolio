import type { Metadata } from "next";
import {
  isAuthConfigured,
  isServerDeviceExcluded,
  isServerSessionAuthenticated,
} from "@/lib/analytics/auth";
import { getAnalyticsSummary } from "@/lib/analytics/store";
import { AnalyticsLogin } from "@/components/analytics/AnalyticsLogin";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Private Analytics",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function AnalyticsPage() {
  const configured = isAuthConfigured();
  const authenticated = configured
    ? await isServerSessionAuthenticated()
    : false;

  if (!authenticated) {
    return <AnalyticsLogin configured={configured} />;
  }

  const [initialSummary, initialExcluded] = await Promise.all([
    getAnalyticsSummary(),
    isServerDeviceExcluded(),
  ]);
  return (
    <AnalyticsDashboard
      initialSummary={initialSummary}
      initialExcluded={initialExcluded}
    />
  );
}
