import { NextResponse } from "next/server";
import {
  EXCLUDE_COOKIE_MAX_AGE,
  EXCLUDE_COOKIE_NAME,
  isAuthConfigured,
  isRequestAuthenticated,
  isRequestExcluded,
  shouldUseSecureCookie,
} from "@/lib/analytics/auth";
import { isSameOriginRequest } from "@/lib/analytics/privacy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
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
  return NextResponse.json(
    { excluded: isRequestExcluded(request) },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }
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

  let excluded = true;
  try {
    const body = (await request.json()) as { excluded?: unknown };
    excluded = Boolean(body.excluded);
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const response = NextResponse.json(
    { excluded },
    { status: 200, headers: NO_STORE_HEADERS },
  );

  response.cookies.set(EXCLUDE_COOKIE_NAME, excluded ? "1" : "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: excluded ? EXCLUDE_COOKIE_MAX_AGE : 0,
  });

  return response;
}
