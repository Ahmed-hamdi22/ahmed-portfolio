import { NextResponse } from "next/server";
import { isRequestExcluded } from "@/lib/analytics/auth";
import {
  clampDurationSeconds,
  classifySource,
  getAnonymousDailyVisitorId,
  getCountryFromHeaders,
  getHashedRateLimitKey,
  getUtcDay,
  isBotUserAgent,
  isSameOriginRequest,
  parseBrowser,
  parseDevice,
  parseLinkType,
  sanitizeLabel,
  sanitizePath,
  sanitizeReferrerPage,
  shouldRespectPrivacySignal,
} from "@/lib/analytics/privacy";
import { consumeRateLimit } from "@/lib/analytics/rate-limit";
import { recordAnalyticsEvent } from "@/lib/analytics/store";
import type { AnalyticsEventType } from "@/lib/analytics/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EVENT_TYPES = new Set<AnalyticsEventType>([
  "pageview",
  "project_view",
  "link_click",
  "engagement",
]);

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return new NextResponse(null, { status: 403, headers: NO_STORE_HEADERS });
  }

  // Never count visits from an owner device marked excluded after login.
  if (isRequestExcluded(request)) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  // Respect visitor privacy signals (Do Not Track / Global Privacy Control).
  if (shouldRespectPrivacySignal(request.headers)) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBotUserAgent(userAgent)) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const rlKey = getHashedRateLimitKey(request.headers, "collect");
  const rl = await consumeRateLimit(rlKey, 120, 60);
  if (!rl.allowed) {
    return new NextResponse(null, {
      status: 429,
      headers: {
        ...NO_STORE_HEADERS,
        "Retry-After": String(rl.retryAfterSeconds),
      },
    });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 4096) {
    return new NextResponse(null, { status: 413, headers: NO_STORE_HEADERS });
  }

  let body: Record<string, unknown>;
  try {
    const rawText = await request.text();
    if (rawText.length > 4096) {
      return new NextResponse(null, { status: 413, headers: NO_STORE_HEADERS });
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object") {
      return new NextResponse(null, { status: 400, headers: NO_STORE_HEADERS });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return new NextResponse(null, { status: 400, headers: NO_STORE_HEADERS });
  }

  const rawType = body.type;
  if (
    typeof rawType !== "string" ||
    !ALLOWED_EVENT_TYPES.has(rawType as AnalyticsEventType)
  ) {
    return new NextResponse(null, { status: 400, headers: NO_STORE_HEADERS });
  }
  const type = rawType as AnalyticsEventType;

  const cleanPath = sanitizePath(
    typeof body.path === "string" ? body.path : "/",
  );
  if (!cleanPath) {
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  const requestHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const rawReferrer =
    typeof body.referrer === "string" ? body.referrer : undefined;

  const day = getUtcDay();
  const device = parseDevice(userAgent);
  const browser = parseBrowser(userAgent);
  const country = getCountryFromHeaders(request.headers);
  const source = classifySource(
    rawReferrer,
    typeof body.utmSource === "string" ? body.utmSource : undefined,
    requestHost,
  );
  const referrerPage =
    type === "pageview"
      ? sanitizeReferrerPage(rawReferrer, requestHost)
      : undefined;
  const vid = getAnonymousDailyVisitorId(request.headers, day, device, browser);

  const project =
    type === "project_view" || type === "link_click"
      ? sanitizeLabel(typeof body.project === "string" ? body.project : undefined)
      : undefined;
  const link = type === "link_click" ? parseLinkType(body.link) : undefined;
  const durationSec =
    type === "engagement" ? clampDurationSeconds(body.durationSec) : undefined;
  const engaged =
    type === "engagement" ? Boolean(body.engaged) : undefined;
  const returning =
    type === "pageview" && typeof body.returning === "boolean"
      ? body.returning
      : undefined;

  if (type === "project_view" && !project) {
    return new NextResponse(null, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (type === "link_click" && !link) {
    return new NextResponse(null, { status: 400, headers: NO_STORE_HEADERS });
  }

  // Round timestamp to the nearest minute to avoid precise timing correlation.
  const ts = Math.floor(Date.now() / 60_000) * 60_000;

  await recordAnalyticsEvent({
    type,
    day,
    ts,
    vid,
    path: cleanPath,
    source,
    country,
    device,
    browser,
    ...(referrerPage ? { referrerPage } : {}),
    ...(project ? { project } : {}),
    ...(link ? { link } : {}),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(engaged !== undefined ? { engaged } : {}),
    ...(returning !== undefined ? { returning } : {}),
  });

  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}
