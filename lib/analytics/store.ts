import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type {
  AnalyticsSummary,
  CountEntry,
  DailySeriesPoint,
  StoredAnalyticsEvent,
  TrafficAlert,
} from "./types";
import { escapeCsvCell, getUtcDay } from "./privacy";

const MAX_LOCAL_EVENTS = 50_000;
const MAX_REDIS_EVENTS = 10_000;
const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const LOCAL_DATA_DIR = isVercel
  ? path.join(os.tmpdir(), "portfolio-analytics")
  : path.join(process.cwd(), ".analytics-data");
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, "events.json");
const REDIS_EVENTS_KEY = "portfolio:analytics:events:v1";

const globalForAnalytics = globalThis as typeof globalThis & {
  __portfolioAnalyticsEvents?: StoredAnalyticsEvent[];
};

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim() ||
    process.env.REDIS_REST_URL?.trim() ||
    process.env.STORAGE_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim() ||
    process.env.REDIS_REST_TOKEN?.trim() ||
    process.env.STORAGE_REST_API_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function getStorageMode(): "redis" | "local" | "vercel-ephemeral" {
  if (getRedisConfig()) return "redis";
  if (isVercel) return "vercel-ephemeral";
  return "local";
}

async function readLocalEvents(): Promise<StoredAnalyticsEvent[]> {
  try {
    const raw = await fs.readFile(LOCAL_DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      globalForAnalytics.__portfolioAnalyticsEvents =
        parsed as StoredAnalyticsEvent[];
      return parsed as StoredAnalyticsEvent[];
    }
  } catch {
    // Fall back to in-memory buffer for warm serverless instances
  }
  return globalForAnalytics.__portfolioAnalyticsEvents ?? [];
}

async function writeLocalEvents(events: StoredAnalyticsEvent[]): Promise<void> {
  const trimmed =
    events.length > MAX_LOCAL_EVENTS
      ? events.slice(events.length - MAX_LOCAL_EVENTS)
      : events;
  globalForAnalytics.__portfolioAnalyticsEvents = trimmed;
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  const tempFile = `${LOCAL_DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(trimmed), "utf8");
  await fs.rename(tempFile, LOCAL_DATA_FILE);
}

let writeQueue: Promise<void> = Promise.resolve();

export async function recordAnalyticsEvent(
  event: StoredAnalyticsEvent,
): Promise<void> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const response = await fetch(`${redis.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["LPUSH", REDIS_EVENTS_KEY, JSON.stringify(event)],
          ["LTRIM", REDIS_EVENTS_KEY, 0, MAX_REDIS_EVENTS - 1],
        ]),
        cache: "no-store",
      });
      if (response.ok) {
        const result = (await response.json().catch(() => null)) as
          | Array<{ error?: string }>
          | null;
        const firstError = result?.find((r) => r?.error)?.error;
        if (!firstError) return;
        console.error("[analytics] Redis pipeline error:", firstError);
      } else {
        console.error(
          `[analytics] Redis write failed with HTTP ${response.status}`,
        );
      }
    } catch (err) {
      console.error("[analytics] Redis write exception:", err);
    }
  }

  writeQueue = writeQueue
    .then(async () => {
      const current = await readLocalEvents();
      current.push(event);
      await writeLocalEvents(current);
    })
    .catch((err) => {
      console.error("[analytics] Fallback local write failed:", err);
    });
  await writeQueue;
}

async function readAllEvents(): Promise<StoredAnalyticsEvent[]> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      // Use POST JSON command array to avoid URL-encoding issues with ':' in keys
      const response = await fetch(redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          "LRANGE",
          REDIS_EVENTS_KEY,
          0,
          MAX_REDIS_EVENTS - 1,
        ]),
        cache: "no-store",
      });
      if (response.ok) {
        const payload = (await response.json()) as {
          result?: string[];
          error?: string;
        };
        if (payload.error) {
          console.error("[analytics] Redis read error:", payload.error);
        } else if (Array.isArray(payload.result)) {
          const events: StoredAnalyticsEvent[] = [];
          for (const item of payload.result) {
            try {
              const parsed = JSON.parse(item) as StoredAnalyticsEvent;
              if (
                parsed &&
                typeof parsed.day === "string" &&
                typeof parsed.type === "string"
              ) {
                events.push(parsed);
              }
            } catch {
              // Skip malformed record
            }
          }
          return events;
        }
      } else {
        console.error(
          `[analytics] Redis read failed with HTTP ${response.status}`,
        );
      }
    } catch (err) {
      console.error("[analytics] Redis read exception:", err);
    }
  }
  return readLocalEvents();
}

function getDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return getUtcDay(d);
}

function formatShortLabel(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const d = new Date(Date.UTC(year, (month ?? 1) - 1, date ?? 1));
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function toCountEntries(
  counts: Map<string, number>,
  limit = 10,
): CountEntry[] {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((sum, [, count]) => sum + count, 0);
  return sorted.slice(0, limit).map(([name, count]) => ({
    name,
    count,
    percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
  }));
}

function increment(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function percentOf(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 1000) / 10);
}

function buildTrafficAlerts(last30Days: DailySeriesPoint[]): TrafficAlert[] {
  const alerts: TrafficAlert[] = [];
  if (last30Days.length < 9) return alerts;

  const today = last30Days[last30Days.length - 1];
  const yesterday = last30Days[last30Days.length - 2];

  // Trailing 7 completed days before yesterday (for drop comparison)
  const prior7BeforeYesterday = last30Days.slice(-9, -2);
  const avgPrior7 =
    prior7BeforeYesterday.reduce((s, d) => s + d.visitors, 0) /
    prior7BeforeYesterday.length;

  // Trailing 7 completed days before today (for spike comparison)
  const prior7BeforeToday = last30Days.slice(-8, -1);
  const avgBeforeToday =
    prior7BeforeToday.reduce((s, d) => s + d.visitors, 0) /
    prior7BeforeToday.length;

  // 1. Sudden spike alert (today >= 2.5x 7-day avg and >= 10 visitors)
  if (today.visitors >= 10 && avgBeforeToday > 0 && today.visitors >= avgBeforeToday * 2.5) {
    const ratio = (today.visitors / avgBeforeToday).toFixed(1);
    alerts.push({
      id: `spike-${today.date}`,
      kind: "spike",
      severity: "info",
      title: `Traffic spike detected today (${ratio}× average)`,
      message: `You have ${today.visitors} visitors today (${today.date}) compared to your 7-day average of ${avgBeforeToday.toFixed(1)}/day.`,
    });
  } else if (
    today.visitors >= 10 &&
    avgBeforeToday === 0
  ) {
    alerts.push({
      id: `spike-${today.date}`,
      kind: "spike",
      severity: "info",
      title: "Sudden jump in traffic today",
      message: `You received ${today.visitors} visitors today after 7 quiet days.`,
    });
  }

  // 2. Full-day drop to zero alert (yesterday had 0 visitors after active week)
  if (yesterday.visitors === 0 && avgPrior7 >= 1) {
    alerts.push({
      id: `drop-${yesterday.date}`,
      kind: "drop",
      severity: "warning",
      title: `Traffic dropped to zero on ${yesterday.label}`,
      message: `Yesterday (${yesterday.date}) recorded 0 visitors after averaging ${avgPrior7.toFixed(1)}/day over the previous 7 days. Check if your site or tracking script is reachable.`,
    });
  }

  return alerts;
}

function buildDailySummaryText(params: {
  date: string;
  visitors: number;
  pageviews: number;
  conversionRate: number;
  todaySources: Map<string, number>;
  todayLinks: Map<string, number>;
}): string {
  const { date, visitors, pageviews, conversionRate, todaySources, todayLinks } =
    params;
  const sourceList = [...todaySources.entries()]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name} (${count})`)
    .join(", ");

  const clicksLine = [
    `GitHub: ${todayLinks.get("GitHub") ?? 0}`,
    `WhatsApp: ${todayLinks.get("WhatsApp") ?? 0}`,
    `Email: ${todayLinks.get("Email") ?? 0}`,
    `CV: ${todayLinks.get("CV Download") ?? 0}`,
  ].join(" | ");

  return [
    `Portfolio Daily Summary — ${date}`,
    `Visitors: ${visitors} | Page Views: ${pageviews} | 30d Conversion: ${conversionRate}%`,
    `Sources: ${sourceList || "None yet"}`,
    `Clicks: ${clicksLine}`,
  ].join("\n");
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const events = await readAllEvents();
  const today = getUtcDay();
  const weekCutoff = getDateDaysAgo(6);
  const monthCutoff = getDateDaysAgo(29);

  interface DayBucket {
    visitors: Set<string>;
    pageviews: number;
    linkClicks: number;
    converted: Set<string>;
    durationTotal: number;
    durationCount: number;
    bounces: number;
    engagementTotal: number;
  }

  const dayMap = new Map<string, DayBucket>();
  for (let i = 29; i >= 0; i--) {
    dayMap.set(getDateDaysAgo(i), {
      visitors: new Set(),
      pageviews: 0,
      linkClicks: 0,
      converted: new Set(),
      durationTotal: 0,
      durationCount: 0,
      bounces: 0,
      engagementTotal: 0,
    });
  }

  const todayVisitors = new Set<string>();
  const weeklyVisitors = new Set<string>();
  const monthlyVisitors = new Set<string>();
  const allTimeVisitors = new Set<string>();

  const monthlyConverted = new Set<string>();
  const monthlyWhatsapp = new Set<string>();
  const monthlyEmail = new Set<string>();
  const monthlyCv = new Set<string>();

  const newVisitorSet = new Set<string>();
  const returningVisitorSet = new Set<string>();

  let todayPageviews = 0;
  let todayClicks = 0;
  let weeklyPageviews = 0;
  let weeklyClicks = 0;
  let monthlyPageviews = 0;
  let monthlyClicks = 0;
  let allTimePageviews = 0;
  let allTimeClicks = 0;

  let durationSum = 0;
  let durationSamples = 0;
  let bouncedSessions = 0;
  let engagementSessions = 0;

  const sources = new Map<string, number>([
    ["LinkedIn", 0],
    ["Facebook", 0],
    ["Google", 0],
    ["Direct", 0],
  ]);
  const todaySources = new Map<string, number>();
  const todayLinks = new Map<string, number>();
  const referrers = new Map<string, number>();
  const countries = new Map<string, number>();
  const devices = new Map<string, number>();
  const browsers = new Map<string, number>();
  const pages = new Map<string, number>();
  const projects = new Map<string, number>();
  const links = new Map<string, number>([
    ["GitHub", 0],
    ["WhatsApp", 0],
    ["Email", 0],
    ["CV Download", 0],
  ]);

  for (const event of events) {
    const inToday = event.day === today;
    const inWeek = event.day >= weekCutoff && event.day <= today;
    const inMonth = event.day >= monthCutoff && event.day <= today;
    const visitorDayKey = `${event.day}:${event.vid}`;
    const bucket = dayMap.get(event.day);

    if (event.type === "pageview") {
      allTimePageviews += 1;
      allTimeVisitors.add(visitorDayKey);

      if (inMonth) {
        monthlyPageviews += 1;
        monthlyVisitors.add(visitorDayKey);

        if (event.returning === true) {
          returningVisitorSet.add(visitorDayKey);
        } else {
          newVisitorSet.add(visitorDayKey);
        }

        if (bucket) {
          bucket.pageviews += 1;
          bucket.visitors.add(event.vid);
        }

        increment(sources, event.source || "Direct");
        if (event.referrerPage) {
          increment(referrers, event.referrerPage);
        }
        increment(countries, event.country || "Unknown");
        increment(devices, event.device || "Other");
        increment(browsers, event.browser || "Other");
        increment(pages, event.path || "/");
      }

      if (inWeek) {
        weeklyPageviews += 1;
        weeklyVisitors.add(visitorDayKey);
      }

      if (inToday) {
        todayPageviews += 1;
        todayVisitors.add(event.vid);
        increment(todaySources, event.source || "Direct");
      }
    } else if (event.type === "project_view") {
      if (inMonth && event.project) {
        increment(projects, event.project);
      }
    } else if (event.type === "link_click") {
      allTimeClicks += 1;
      if (inMonth) {
        monthlyClicks += 1;
        if (bucket) bucket.linkClicks += 1;
        if (event.link) {
          increment(links, event.link);
          if (
            event.link === "WhatsApp" ||
            event.link === "Email" ||
            event.link === "CV Download"
          ) {
            monthlyConverted.add(visitorDayKey);
            if (bucket) bucket.converted.add(event.vid);
            if (event.link === "WhatsApp") monthlyWhatsapp.add(visitorDayKey);
            if (event.link === "Email") monthlyEmail.add(visitorDayKey);
            if (event.link === "CV Download") monthlyCv.add(visitorDayKey);
          }
        }
      }
      if (inWeek) weeklyClicks += 1;
      if (inToday) {
        todayClicks += 1;
        if (event.link) increment(todayLinks, event.link);
      }
    } else if (event.type === "engagement" && inMonth) {
      const dur =
        typeof event.durationSec === "number" &&
        Number.isFinite(event.durationSec)
          ? Math.max(0, Math.min(1800, event.durationSec))
          : 0;
      durationSum += dur;
      durationSamples += 1;
      engagementSessions += 1;
      if (event.engaged === false) {
        bouncedSessions += 1;
      }
      if (bucket) {
        bucket.durationTotal += dur;
        bucket.durationCount += 1;
        bucket.engagementTotal += 1;
        if (event.engaged === false) bucket.bounces += 1;
      }
    }
  }

  const last30Days: DailySeriesPoint[] = [...dayMap.entries()].map(
    ([date, bucket]) => ({
      date,
      label: formatShortLabel(date),
      visitors: bucket.visitors.size,
      pageviews: bucket.pageviews,
      linkClicks: bucket.linkClicks,
      conversions: bucket.converted.size,
      avgTimeSec:
        bucket.durationCount > 0
          ? Math.round(bucket.durationTotal / bucket.durationCount)
          : 0,
      bounceRate:
        bucket.engagementTotal > 0
          ? Math.round((bucket.bounces / bucket.engagementTotal) * 1000) / 10
          : 0,
    }),
  );

  // If a visitor had both a new and returning event in the same day bucket, count as returning.
  for (const key of returningVisitorSet) {
    newVisitorSet.delete(key);
  }
  const newVisitors = newVisitorSet.size;
  const returningVisitors = returningVisitorSet.size;
  const splitTotal = newVisitors + returningVisitors;

  const totalMonthlyVisitors = monthlyVisitors.size;
  const conversionRate = percentOf(monthlyConverted.size, totalMonthlyVisitors);

  const sourceTotal = [...sources.values()].reduce((s, c) => s + c, 0);
  const orderedSources: CountEntry[] = [...sources.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name,
      count,
      percent: percentOf(count, sourceTotal),
    }));

  const linkTotal = [...links.values()].reduce((s, c) => s + c, 0);
  const orderedLinks: CountEntry[] = [...links.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name,
      count,
      percent: percentOf(count, linkTotal),
    }));

  const alerts = buildTrafficAlerts(last30Days);
  const dailySummaryText = buildDailySummaryText({
    date: today,
    visitors: todayVisitors.size,
    pageviews: todayPageviews,
    conversionRate,
    todaySources,
    todayLinks,
  });

  return {
    generatedAt: new Date().toISOString(),
    storageMode: getStorageMode(),
    today: {
      date: today,
      visitors: todayVisitors.size,
      pageviews: todayPageviews,
      linkClicks: todayClicks,
    },
    weekly: {
      visitors: weeklyVisitors.size,
      pageviews: weeklyPageviews,
      linkClicks: weeklyClicks,
    },
    monthly: {
      visitors: totalMonthlyVisitors,
      pageviews: monthlyPageviews,
      linkClicks: monthlyClicks,
    },
    allTime: {
      visitors: allTimeVisitors.size,
      pageviews: allTimePageviews,
      linkClicks: allTimeClicks,
    },
    conversion: {
      rate: conversionRate,
      convertedVisitors: monthlyConverted.size,
      totalVisitors: totalMonthlyVisitors,
      whatsappRate: percentOf(monthlyWhatsapp.size, totalMonthlyVisitors),
      whatsappVisitors: monthlyWhatsapp.size,
      emailRate: percentOf(monthlyEmail.size, totalMonthlyVisitors),
      emailVisitors: monthlyEmail.size,
      cvRate: percentOf(monthlyCv.size, totalMonthlyVisitors),
      cvVisitors: monthlyCv.size,
    },
    engagement: {
      avgTimeOnPageSec:
        durationSamples > 0 ? Math.round(durationSum / durationSamples) : 0,
      bounceRate: percentOf(bouncedSessions, engagementSessions),
      sampleCount: engagementSessions,
    },
    audienceSplit: {
      newVisitors,
      returningVisitors,
      newPercent: percentOf(newVisitors, splitTotal),
      returningPercent: percentOf(returningVisitors, splitTotal),
    },
    alerts,
    dailySummaryText,
    last30Days,
    sources: orderedSources,
    topReferrers: toCountEntries(referrers, 10),
    countries: toCountEntries(countries, 10),
    devices: toCountEntries(devices, 6),
    browsers: toCountEntries(browsers, 6),
    topPages: toCountEntries(pages, 10),
    topProjects: toCountEntries(projects, 10),
    topLinks: orderedLinks,
  };
}

export function buildLast30DaysCsv(summary: AnalyticsSummary): string {
  const header = [
    "Date",
    "Visitors",
    "Page Views",
    "Link Clicks",
    "Converting Visitors",
    "Avg Time On Page (sec)",
    "Bounce Rate (%)",
  ].join(",");

  const rows = summary.last30Days.map((day) =>
    [
      escapeCsvCell(day.date),
      escapeCsvCell(day.visitors),
      escapeCsvCell(day.pageviews),
      escapeCsvCell(day.linkClicks),
      escapeCsvCell(day.conversions),
      escapeCsvCell(day.avgTimeSec),
      escapeCsvCell(day.bounceRate),
    ].join(","),
  );

  return [header, ...rows].join("\n");
}
