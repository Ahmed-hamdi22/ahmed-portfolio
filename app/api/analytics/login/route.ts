import { NextResponse } from "next/server";
import {
  EXCLUDE_COOKIE_MAX_AGE,
  EXCLUDE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createSessionToken,
  isAuthConfigured,
  shouldUseSecureCookie,
  verifyDashboardPassword,
} from "@/lib/analytics/auth";
import {
  getHashedRateLimitKey,
  isSameOriginRequest,
} from "@/lib/analytics/privacy";
import { consumeRateLimit, resetRateLimit } from "@/lib/analytics/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60; // 15 minutes

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (!isAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Dashboard password is not configured. Set ANALYTICS_DASHBOARD_PASSWORD or ANALYTICS_DASHBOARD_PASSWORD_HASH in your environment.",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const rlKey = getHashedRateLimitKey(request.headers, "login");
  const rl = await consumeRateLimit(
    rlKey,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_SECONDS,
  );

  if (!rl.allowed) {
    const minutes = Math.max(1, Math.ceil(rl.retryAfterSeconds / 60));
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rl.retryAfterSeconds),
        },
      },
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (!verifyDashboardPassword(password)) {
    return NextResponse.json(
      {
        error: "Invalid password.",
        remainingAttempts: rl.remaining,
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  // Successful login resets the failed-attempt window for this hashed key.
  await resetRateLimit(rlKey);

  const { token, maxAge } = createSessionToken();
  const response = NextResponse.json(
    { authenticated: true },
    { status: 200, headers: NO_STORE_HEADERS },
  );

  const secure = shouldUseSecureCookie(request);

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure,
    path: "/",
    maxAge,
  });

  // Automatically exclude this owner device from analytics for 1 year.
  response.cookies.set(EXCLUDE_COOKIE_NAME, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: EXCLUDE_COOKIE_MAX_AGE,
  });

  return response;
}
