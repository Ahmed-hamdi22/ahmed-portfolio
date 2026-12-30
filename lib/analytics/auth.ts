import crypto from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "portfolio_analytics_session";
export const EXCLUDE_COOKIE_NAME = "portfolio_analytics_exclude";
export const EXCLUDE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

interface SessionPayload {
  sid: string;
  iat: number;
  exp: number;
}

export function isAuthConfigured(): boolean {
  return Boolean(
    process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH?.trim() ||
      process.env.ANALYTICS_DASHBOARD_PASSWORD?.trim(),
  );
}

function getSessionSecret(): string | null {
  const explicit = process.env.ANALYTICS_SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;

  const fallbackSource =
    process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH?.trim() ||
    process.env.ANALYTICS_DASHBOARD_PASSWORD?.trim();
  if (!fallbackSource) return null;

  return crypto
    .createHmac("sha256", "portfolio-analytics-session-key-v1")
    .update(fallbackSource)
    .digest("hex");
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Supports either:
 * - ANALYTICS_DASHBOARD_PASSWORD_HASH="scrypt:<saltHex>:<hashHex>" (recommended)
 * - ANALYTICS_DASHBOARD_PASSWORD="<strong-password>" (hashed at compare time with scrypt)
 */
export function verifyDashboardPassword(input: string): boolean {
  if (!input || typeof input !== "string" || input.length > 256) {
    return false;
  }

  const configuredHash = process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH?.trim();
  if (configuredHash) {
    const parts = configuredHash.split(":");
    if (parts.length !== 3 || parts[0] !== "scrypt") return false;
    const [, saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;
    try {
      const salt = Buffer.from(saltHex, "hex");
      const expected = Buffer.from(hashHex, "hex");
      const actual = crypto.scryptSync(input, salt, expected.length);
      return (
        actual.length === expected.length &&
        crypto.timingSafeEqual(actual, expected)
      );
    } catch {
      return false;
    }
  }

  const configuredPassword = process.env.ANALYTICS_DASHBOARD_PASSWORD?.trim();
  if (!configuredPassword) return false;

  const salt = crypto
    .createHash("sha256")
    .update(`pw-salt:${configuredPassword.length}`)
    .digest();
  const actual = crypto.scryptSync(input, salt, 32);
  const expected = crypto.scryptSync(configuredPassword, salt, 32);
  return crypto.timingSafeEqual(actual, expected);
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 32);
  return `scrypt:${salt.toString("hex")}:${derived.toString("hex")}`;
}

export function createSessionToken(): { token: string; maxAge: number } {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("Analytics authentication is not configured.");
  }
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sid: crypto.randomBytes(16).toString("hex"),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return {
    token: `${encoded}.${signature}`,
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token || typeof token !== "string") return false;
  const secret = getSessionSecret();
  if (!secret) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return false;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  if (!timingSafeStringEqual(signature, expectedSig)) return false;

  try {
    const raw = Buffer.from(encoded, "base64url").toString("utf8");
    const payload = JSON.parse(raw) as Partial<SessionPayload>;
    const now = Math.floor(Date.now() / 1000);
    return (
      typeof payload.sid === "string" &&
      payload.sid.length >= 16 &&
      typeof payload.exp === "number" &&
      payload.exp > now &&
      typeof payload.iat === "number" &&
      payload.iat <= now + 60
    );
  } catch {
    return false;
  }
}

export function shouldUseSecureCookie(request?: Request): boolean {
  if (request) {
    const proto = request.headers.get("x-forwarded-proto");
    if (proto) return proto.split(",")[0]?.trim() === "https";
    try {
      return new URL(request.url).protocol === "https:";
    } catch {
      return process.env.NODE_ENV === "production";
    }
  }
  return process.env.NODE_ENV === "production";
}

export async function isServerSessionAuthenticated(): Promise<boolean> {
  if (!isAuthConfigured()) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function isRequestAuthenticated(request: Request): boolean {
  if (!isAuthConfigured()) return false;
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE_NAME) {
      const value = rest.join("=");
      try {
        return verifySessionToken(decodeURIComponent(value));
      } catch {
        return false;
      }
    }
  }
  return false;
}

export function isRequestExcluded(request: Request): boolean {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === EXCLUDE_COOKIE_NAME) {
      return rest.join("=").trim() === "1";
    }
  }
  return false;
}

export async function isServerDeviceExcluded(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.get(EXCLUDE_COOKIE_NAME)?.value === "1";
}
