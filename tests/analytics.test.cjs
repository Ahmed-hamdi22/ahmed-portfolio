const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

function loadTs(relative) {
  const source = fs.readFileSync(path.join(root, relative), "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const moduleObj = { exports: {} };
  const customRequire = (id) => {
    if (id === "next/headers") {
      return { cookies: async () => ({ get: () => undefined }) };
    }
    if (id === "./privacy") return loadTs("lib/analytics/privacy.ts");
    if (id === "./redis-config") return loadTs("lib/analytics/redis-config.ts");
    return require(id);
  };

  const sandbox = {
    module: moduleObj,
    exports: moduleObj.exports,
    require: customRequire,
    process,
    Buffer,
    URL,
    Headers,
    Intl,
    console,
    Date,
    setTimeout,
    clearTimeout,
    fetch: globalThis.fetch,
  };
  vm.runInNewContext(transpiled, sandbox, { filename: relative });
  return moduleObj.exports;
}

const privacy = loadTs("lib/analytics/privacy.ts");
const auth = loadTs("lib/analytics/auth.ts");
const rateLimit = loadTs("lib/analytics/rate-limit.ts");
const redisConfig = loadTs("lib/analytics/redis-config.ts");

test("classifySource accurately identifies LinkedIn, Facebook, Google, and Direct", () => {
  assert.equal(
    privacy.classifySource("https://www.linkedin.com/feed/", "", "example.com"),
    "LinkedIn",
  );
  assert.equal(
    privacy.classifySource("https://lnkd.in/abc123", "", "example.com"),
    "LinkedIn",
  );
  assert.equal(
    privacy.classifySource("https://m.facebook.com/", "", "example.com"),
    "Facebook",
  );
  assert.equal(
    privacy.classifySource("https://www.google.com/search?q=ahmed", "", "example.com"),
    "Google",
  );
  assert.equal(
    privacy.classifySource("", "", "example.com"),
    "Direct",
  );
  assert.equal(
    privacy.classifySource("https://example.com/about", "", "example.com"),
    "Direct",
  );
  assert.equal(
    privacy.classifySource("", "linkedin", "example.com"),
    "LinkedIn",
  );
  assert.equal(
    privacy.classifySource("https://news.ycombinator.com/", "", "example.com"),
    "Other",
  );
});

test("device, browser, bot, and path sanitizers work without storing PII", () => {
  assert.equal(
    privacy.parseDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1"),
    "Mobile",
  );
  assert.equal(
    privacy.parseDevice("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15"),
    "Tablet",
  );
  assert.equal(
    privacy.parseDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0"),
    "Desktop",
  );
  assert.equal(
    privacy.parseBrowser("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0.0.0 Edg/130.0.0.0"),
    "Edge",
  );
  assert.equal(
    privacy.parseBrowser("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0.0.0"),
    "Chrome",
  );
  assert.equal(privacy.isBotUserAgent("Googlebot/2.1"), true);
  assert.equal(privacy.isBotUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0"), false);

  assert.equal(privacy.sanitizePath("/?secret=123#hash"), "/");
  assert.equal(privacy.sanitizePath("/analytics"), "");
  assert.equal(privacy.sanitizePath("/api/analytics/stats"), "");

  const h = new Headers({ "x-vercel-ip-country": "EG", "x-forwarded-for": "203.0.113.10" });
  const country = privacy.getCountryFromHeaders(h);
  assert.ok(country.includes("EG"));
  const vid1 = privacy.getAnonymousDailyVisitorId(h, "2026-12-29", "Desktop", "Chrome");
  const vid2 = privacy.getAnonymousDailyVisitorId(h, "2026-12-30", "Desktop", "Chrome");
  assert.notEqual(vid1, vid2);
  assert.ok(!vid1.includes("203.0.113.10"));
});

test("scrypt password verification and signed session tokens fail closed", () => {
  const prevPw = process.env.ANALYTICS_DASHBOARD_PASSWORD;
  const prevHash = process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH;
  const prevSecret = process.env.ANALYTICS_SESSION_SECRET;

  delete process.env.ANALYTICS_DASHBOARD_PASSWORD;
  delete process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH;
  assert.equal(auth.isAuthConfigured(), false);
  assert.equal(auth.verifyDashboardPassword("anything"), false);

  const hash = auth.hashPasswordScrypt("S3cure!Pass#2026");
  process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH = hash;
  process.env.ANALYTICS_SESSION_SECRET = "test-session-secret-longer-than-16-chars";

  assert.equal(auth.isAuthConfigured(), true);
  assert.equal(auth.verifyDashboardPassword("S3cure!Pass#2026"), true);
  assert.equal(auth.verifyDashboardPassword("wrong-password"), false);

  const { token } = auth.createSessionToken();
  assert.equal(auth.verifySessionToken(token), true);
  assert.equal(auth.verifySessionToken(`${token}tampered`), false);

  if (prevPw === undefined) delete process.env.ANALYTICS_DASHBOARD_PASSWORD;
  else process.env.ANALYTICS_DASHBOARD_PASSWORD = prevPw;
  if (prevHash === undefined) delete process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH;
  else process.env.ANALYTICS_DASHBOARD_PASSWORD_HASH = prevHash;
  if (prevSecret === undefined) delete process.env.ANALYTICS_SESSION_SECRET;
  else process.env.ANALYTICS_SESSION_SECRET = prevSecret;
});

test("referrer page sanitizer, duration clamp, and CSV escaping work safely", () => {
  assert.equal(
    privacy.sanitizeReferrerPage("https://www.linkedin.com/feed/update/123?trk=secret#top", "example.com"),
    "linkedin.com/feed/update/123",
  );
  assert.equal(
    privacy.sanitizeReferrerPage("https://example.com/projects", "example.com"),
    undefined,
  );
  assert.equal(
    privacy.sanitizeReferrerPage("javascript:alert(1)", "example.com"),
    undefined,
  );
  assert.equal(privacy.clampDurationSeconds(-5), 0);
  assert.equal(privacy.clampDurationSeconds(42.7), 43);
  assert.equal(privacy.clampDurationSeconds(99999), 1800);
  assert.equal(privacy.escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(privacy.escapeCsvCell("Hello, World"), '"Hello, World"');
  assert.equal(privacy.escapeCsvCell("2026-12-29"), "2026-12-29");
});

test("isSameOriginRequest handles proxy headers and DNT is opt-in", () => {
  const req = {
    headers: new Headers({
      origin: "https://ahmed-hamdi-dev.vercel.app",
      "x-forwarded-host": "ahmed-hamdi-dev.vercel.app, internal.vercel.app",
      "sec-fetch-site": "same-origin",
    }),
  };
  assert.equal(privacy.isSameOriginRequest(req), true);

  const crossOrigin = {
    headers: new Headers({
      origin: "https://evil.example.com",
      host: "ahmed-hamdi-dev.vercel.app",
      "sec-fetch-site": "cross-site",
    }),
  };
  assert.equal(privacy.isSameOriginRequest(crossOrigin), false);

  const dntHeaders = new Headers({ dnt: "1" });
  delete process.env.ANALYTICS_RESPECT_DNT;
  assert.equal(privacy.shouldRespectPrivacySignal(dntHeaders), false);
  process.env.ANALYTICS_RESPECT_DNT = "true";
  assert.equal(privacy.shouldRespectPrivacySignal(dntHeaders), true);
  delete process.env.ANALYTICS_RESPECT_DNT;
});

test("isRequestExcluded detects owner device cookie and redis config detects custom prefixes", () => {
  const excludedReq = {
    headers: new Headers({ cookie: "foo=bar; portfolio_analytics_exclude=1; other=baz" }),
  };
  const normalReq = {
    headers: new Headers({ cookie: "foo=bar" }),
  };
  assert.equal(auth.isRequestExcluded(excludedReq), true);
  assert.equal(auth.isRequestExcluded(normalReq), false);

  const prevUrl = process.env.MY_PORTFOLIO_KV_REST_API_URL;
  const prevTok = process.env.MY_PORTFOLIO_KV_REST_API_TOKEN;
  process.env.MY_PORTFOLIO_KV_REST_API_URL = "https://example.upstash.io/";
  process.env.MY_PORTFOLIO_KV_REST_API_TOKEN = "test-token";

  const cfg = redisConfig.getRedisRestConfig();
  assert.ok(cfg);
  assert.equal(cfg.url, "https://example.upstash.io");
  assert.equal(cfg.token, "test-token");

  if (prevUrl === undefined) delete process.env.MY_PORTFOLIO_KV_REST_API_URL;
  else process.env.MY_PORTFOLIO_KV_REST_API_URL = prevUrl;
  if (prevTok === undefined) delete process.env.MY_PORTFOLIO_KV_REST_API_TOKEN;
  else process.env.MY_PORTFOLIO_KV_REST_API_TOKEN = prevTok;
});

test("rate limiter blocks after max attempts and resets cleanly", async () => {
  const key = `test-key-${Date.now()}`;
  for (let i = 0; i < 5; i++) {
    const r = await rateLimit.consumeRateLimit(key, 5, 60);
    assert.equal(r.allowed, true);
  }
  const blocked = await rateLimit.consumeRateLimit(key, 5, 60);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  await rateLimit.resetRateLimit(key);
  const afterReset = await rateLimit.consumeRateLimit(key, 5, 60);
  assert.equal(afterReset.allowed, true);
});
