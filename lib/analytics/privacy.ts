import crypto from "node:crypto";
import type {
  BrowserType,
  ClickLinkType,
  DeviceType,
  TrafficSource,
} from "./types";

const BOT_PATTERN =
  /bot|crawler|spider|slurp|mediapartners|facebookexternalhit|linkedinbot|whatsapp|twitterbot|telegrambot|discordbot|bingpreview|lighthouse|pagespeed|headlesschrome|phantomjs|puppeteer|playwright|curl|wget|python-requests|go-http-client|uptimerobot|pingdom|statuscake|monitor/i;

const REGION_DISPLAY =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export function isBotUserAgent(userAgent: string): boolean {
  if (!userAgent) return false;
  return BOT_PATTERN.test(userAgent);
}

export function shouldRespectPrivacySignal(headers: Headers): boolean {
  // Zero-PII analytics (no cookies, no IP storage, no cross-site tracking) runs
  // for all visitors by default, like Plausible/Umami. Set ANALYTICS_RESPECT_DNT=true
  // to drop requests that send DNT: 1 or Sec-GPC: 1.
  if (process.env.ANALYTICS_RESPECT_DNT !== "true") return false;
  const dnt = headers.get("dnt");
  const gpc = headers.get("sec-gpc");
  return dnt === "1" || gpc === "1";
}

export function parseDevice(userAgent: string): DeviceType {
  const ua = userAgent.toLowerCase();
  if (!ua) return "Other";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    return "Tablet";
  }
  if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    return "Mobile";
  }
  if (/windows|macintosh|mac os x|linux|cros/i.test(ua)) {
    return "Desktop";
  }
  return "Other";
}

export function parseBrowser(userAgent: string): BrowserType {
  const ua = userAgent.toLowerCase();
  if (!ua) return "Other";
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/firefox\/|fxios/i.test(ua)) return "Firefox";
  if (/chrome\/|crios/i.test(ua)) return "Chrome";
  if (/safari\//i.test(ua)) return "Safari";
  return "Other";
}

export function classifySource(
  referrer: string | undefined,
  utmSource: string | undefined,
  requestHost: string | null,
): TrafficSource {
  const utm = (utmSource ?? "").trim().toLowerCase();
  if (utm) {
    if (utm.includes("linkedin") || utm === "li") return "LinkedIn";
    if (utm.includes("facebook") || utm === "fb" || utm.includes("instagram") || utm === "ig") {
      return "Facebook";
    }
    if (utm.includes("google")) return "Google";
  }

  const raw = (referrer ?? "").trim();
  if (!raw) return "Direct";

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const ownHost = (requestHost ?? "").split(":")[0].toLowerCase();
    if (ownHost && host === ownHost) return "Direct";
    if (host.includes("linkedin.com") || host === "lnkd.in") return "LinkedIn";
    if (
      host.includes("facebook.com") ||
      host.includes("fb.com") ||
      host === "fb.me" ||
      host.includes("m.facebook.com") ||
      host.includes("l.facebook.com") ||
      host.includes("lm.facebook.com")
    ) {
      return "Facebook";
    }
    if (
      host.includes("google.") ||
      host.includes("googlesyndication.") ||
      host === "goo.gl"
    ) {
      return "Google";
    }
    return "Other";
  } catch {
    return "Direct";
  }
}

export function getCountryFromHeaders(headers: Headers): string {
  const code = (
    headers.get("x-vercel-ip-country") ??
    headers.get("cf-ipcountry") ??
    headers.get("x-country-code") ??
    ""
  )
    .trim()
    .toUpperCase();

  if (!code || code === "XX" || code === "T1" || !/^[A-Z]{2}$/.test(code)) {
    return "Unknown";
  }

  try {
    const name = REGION_DISPLAY?.of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

export function sanitizePath(rawPath: string | undefined): string {
  const value = (rawPath ?? "/").trim();
  if (!value) return "/";
  const withoutQuery = value.split("?")[0]?.split("#")[0] ?? "/";
  const normalized = withoutQuery.startsWith("/")
    ? withoutQuery
    : `/${withoutQuery}`;
  // Never track dashboard or API routes.
  if (
    normalized.startsWith("/analytics") ||
    normalized.startsWith("/api/")
  ) {
    return "";
  }
  return normalized.slice(0, 120).replace(/\/+$/, "") || "/";
}

/**
 * Strips protocol, query strings, hashes, and trailing slashes from a referrer
 * URL so we can display top referring pages without ever storing personal tokens.
 */
export function sanitizeReferrerPage(
  referrer: string | undefined,
  requestHost: string | null,
): string | undefined {
  const raw = (referrer ?? "").trim();
  if (!raw) return undefined;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined;
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const ownHost = (requestHost ?? "")
      .split(":")[0]
      .toLowerCase()
      .replace(/^www\./, "");
    if (!host || (ownHost && host === ownHost)) return undefined;

    const cleanPath = (parsed.pathname || "/").replace(/\/+$/, "") || "/";
    const combined = cleanPath === "/" ? host : `${host}${cleanPath}`;
    return combined.slice(0, 120);
  } catch {
    return undefined;
  }
}

export function clampDurationSeconds(raw: unknown): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(1800, Math.round(num));
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function sanitizeLabel(
  raw: string | undefined,
  maxLength = 100,
): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}

const VALID_LINKS = new Set<ClickLinkType>([
  "GitHub",
  "WhatsApp",
  "Email",
  "CV Download",
]);

export function parseLinkType(raw: unknown): ClickLinkType | undefined {
  if (typeof raw !== "string") return undefined;
  return VALID_LINKS.has(raw as ClickLinkType)
    ? (raw as ClickLinkType)
    : undefined;
}

export function getClientIpForHashing(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "local";
}

// Ephemeral per-process salt mixed with UTC day and optional env secret so
// daily hashes cannot be correlated across days or reversed back to IPs.
const EPHEMERAL_SALT = crypto.randomBytes(32).toString("hex");

export function getAnonymousDailyVisitorId(
  headers: Headers,
  day: string,
  device: DeviceType,
  browser: BrowserType,
): string {
  const baseSecret =
    process.env.ANALYTICS_SESSION_SECRET ||
    process.env.ANALYTICS_DASHBOARD_PASSWORD ||
    EPHEMERAL_SALT;
  const dayKey = crypto
    .createHmac("sha256", baseSecret)
    .update(`vid-salt:${day}`)
    .digest();
  const rawIp = getClientIpForHashing(headers);
  return crypto
    .createHmac("sha256", dayKey)
    .update(`${rawIp}|${device}|${browser}`)
    .digest("hex")
    .slice(0, 16);
}

export function getHashedRateLimitKey(headers: Headers, scope: string): string {
  const secret =
    process.env.ANALYTICS_SESSION_SECRET ||
    process.env.ANALYTICS_DASHBOARD_PASSWORD ||
    EPHEMERAL_SALT;
  const rawIp = getClientIpForHashing(headers);
  return crypto
    .createHmac("sha256", secret)
    .update(`rl:${scope}:${rawIp}`)
    .digest("hex")
    .slice(0, 24);
}

export function getUtcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    fetchSite &&
    fetchSite !== "same-origin" &&
    fetchSite !== "same-site" &&
    fetchSite !== "none"
  ) {
    return false;
  }
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const rawHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!rawHost) return false;
  // Proxies can send comma-separated host values; take the first (client-facing) one.
  const host = rawHost.split(",")[0]?.trim().toLowerCase();
  if (!host) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host;
  } catch {
    return false;
  }
}
