import { NextResponse } from "next/server";
import {
  isAuthConfigured,
  isRequestAuthenticated,
} from "@/lib/analytics/auth";
import { getUtcDay } from "@/lib/analytics/privacy";
import {
  buildLast30DaysCsv,
  getAnalyticsSummary,
} from "@/lib/analytics/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Analytics dashboard is not configured." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (!isRequestAuthenticated(request)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const summary = await getAnalyticsSummary();
  const csv = buildLast30DaysCsv(summary);
  const filename = `portfolio-analytics-30d-${getUtcDay()}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      ...NO_STORE_HEADERS,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
