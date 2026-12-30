export type TrafficSource =
  | "LinkedIn"
  | "Facebook"
  | "Google"
  | "Direct"
  | "Other";

export type DeviceType = "Desktop" | "Mobile" | "Tablet" | "Other";

export type BrowserType =
  | "Chrome"
  | "Safari"
  | "Firefox"
  | "Edge"
  | "Opera"
  | "Other";

export type ClickLinkType =
  | "GitHub"
  | "WhatsApp"
  | "Email"
  | "CV Download";

export type AnalyticsEventType =
  | "pageview"
  | "project_view"
  | "link_click"
  | "engagement";

export interface StoredAnalyticsEvent {
  type: AnalyticsEventType;
  /** YYYY-MM-DD (UTC) */
  day: string;
  /** Epoch milliseconds rounded to the minute to avoid precise timing fingerprints */
  ts: number;
  /** Truncated daily-salted non-reversible visitor token (rotates daily, zero PII) */
  vid: string;
  /** Sanitized pathname without query/hash */
  path: string;
  /** Traffic source classification */
  source: TrafficSource;
  /** Sanitized referrer host + path without query/hash (zero personal tokens) */
  referrerPage?: string;
  /** ISO country code or "Unknown" (from CDN header only, no IP lookup) */
  country: string;
  /** Coarse device category */
  device: DeviceType;
  /** Coarse browser family */
  browser: BrowserType;
  /** Project title for project_view or project clicks */
  project?: string;
  /** Link type for link_click events */
  link?: ClickLinkType;
  /** Duration in seconds for engagement events (clamped 0..1800) */
  durationSec?: number;
  /** Whether the visit was engaged (>=10s, scroll, click, or project view) */
  engaged?: boolean;
  /** Whether the browser had visited before (boolean flag only, zero ID) */
  returning?: boolean;
}

export interface CountEntry {
  name: string;
  count: number;
  percent: number;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  visitors: number;
  pageviews: number;
  linkClicks: number;
  conversions: number;
  avgTimeSec: number;
  bounceRate: number;
}

export interface TrafficAlert {
  id: string;
  kind: "spike" | "drop";
  severity: "warning" | "info";
  title: string;
  message: string;
}

export interface AnalyticsSummary {
  generatedAt: string;
  storageMode: "redis" | "local" | "vercel-ephemeral";
  storageWarning?: string;
  today: {
    date: string;
    visitors: number;
    pageviews: number;
    linkClicks: number;
  };
  weekly: {
    visitors: number;
    pageviews: number;
    linkClicks: number;
  };
  monthly: {
    visitors: number;
    pageviews: number;
    linkClicks: number;
  };
  allTime: {
    visitors: number;
    pageviews: number;
    linkClicks: number;
  };
  conversion: {
    rate: number;
    convertedVisitors: number;
    totalVisitors: number;
    whatsappRate: number;
    whatsappVisitors: number;
    emailRate: number;
    emailVisitors: number;
    cvRate: number;
    cvVisitors: number;
  };
  engagement: {
    avgTimeOnPageSec: number;
    bounceRate: number;
    sampleCount: number;
  };
  audienceSplit: {
    newVisitors: number;
    returningVisitors: number;
    newPercent: number;
    returningPercent: number;
  };
  alerts: TrafficAlert[];
  dailySummaryText: string;
  last30Days: DailySeriesPoint[];
  sources: CountEntry[];
  topReferrers: CountEntry[];
  countries: CountEntry[];
  devices: CountEntry[];
  browsers: CountEntry[];
  topPages: CountEntry[];
  topProjects: CountEntry[];
  topLinks: CountEntry[];
}
