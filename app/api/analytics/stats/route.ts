import { NextResponse } from "next/server";
import {
  isAuthConfigured,
  isRequestAuthenticated,
} from "@/lib/analytics/auth";
import { getAnalyticsSummary } from "@/lib/analytics/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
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
  return NextResponse.json(summary, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}
