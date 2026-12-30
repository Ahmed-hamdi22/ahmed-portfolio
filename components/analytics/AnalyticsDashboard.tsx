"use client";

import { useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Github,
  Globe,
  Languages,
  Link2,
  LogOut,
  Mail,
  MessageCircle,
  Monitor,
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { usePortfolio } from "@/components/providers/PortfolioProvider";
import { dashboardCopy } from "@/lib/analytics/i18n";
import type {
  AnalyticsSummary,
  CountEntry,
  DailySeriesPoint,
} from "@/lib/analytics/types";

function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

function formatDuration(seconds: number, isAr: boolean): string {
  if (!seconds || seconds <= 0) return isAr ? "0 ث" : "0s";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return isAr ? `${secs} ث` : `${secs}s`;
  return isAr ? `${mins} د ${secs} ث` : `${mins}m ${secs}s`;
}

function Last30DaysChart({
  data,
  metric,
  isAr,
}: {
  data: DailySeriesPoint[];
  metric: "visitors" | "pageviews";
  isAr: boolean;
}) {
  const c = dashboardCopy[isAr ? "ar" : "en"];
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const values = data.map((d) =>
    metric === "visitors" ? d.visitors : d.pageviews,
  );
  const maxVal = Math.max(1, ...values);
  const activePoint =
    hoveredIndex !== null ? data[hoveredIndex] : data[data.length - 1];

  return (
    <div className="w-full min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs">
        <div className="flex items-center gap-2 text-[#5e6870] dark:text-[#b4c2cc] min-w-0">
          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm bg-[#e85a42]" />
          <span className="leading-relaxed">
            {activePoint ? (
              <>
                <strong
                  dir="ltr"
                  className="text-[#081827] dark:text-[#f4f0e8]"
                >
                  {activePoint.date}
                </strong>{" "}
                —{" "}
                <strong
                  dir="ltr"
                  className="text-[#081827] dark:text-[#f4f0e8]"
                >
                  {formatNumber(activePoint.visitors)}
                </strong>{" "}
                {activePoint.visitors === 1 ? c.visitorWord : c.visitorsWord},{" "}
                <strong
                  dir="ltr"
                  className="text-[#081827] dark:text-[#f4f0e8]"
                >
                  {formatNumber(activePoint.pageviews)}
                </strong>{" "}
                {activePoint.pageviews === 1 ? c.pageViewWord : c.pageViewsWord}
              </>
            ) : (
              c.hoverHint
            )}
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#5e6870] dark:text-[#b4c2cc] shrink-0">
          {c.peak}: <span dir="ltr">{formatNumber(maxVal)}</span>
        </span>
      </div>

      {/* Scrollable on very small phones so every bar stays tappable */}
      <div className="w-full overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[320px]">
          <div
            dir="ltr"
            className="relative h-48 sm:h-56 w-full flex items-end gap-[3px] sm:gap-1.5 border-b border-[#d7d0c5] dark:border-white/15 pb-1 pt-4"
            role="img"
            aria-label={c.chartAria}
          >
            <div className="pointer-events-none absolute inset-x-0 top-4 bottom-1 flex flex-col justify-between">
              <div className="border-t border-dashed border-[#d7d0c5]/80 dark:border-white/10" />
              <div className="border-t border-dashed border-[#d7d0c5]/80 dark:border-white/10" />
              <div className="border-t border-dashed border-[#d7d0c5]/80 dark:border-white/10" />
            </div>

            {data.map((point, index) => {
              const val =
                metric === "visitors" ? point.visitors : point.pageviews;
              const heightPct = val > 0 ? Math.max(6, (val / maxVal) * 100) : 2;
              const isToday = index === data.length - 1;
              const isHovered = hoveredIndex === index;

              return (
                <button
                  key={point.date}
                  type="button"
                  onClick={() => setHoveredIndex(index)}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(index)}
                  onBlur={() => setHoveredIndex(null)}
                  aria-label={`${point.label}: ${point.visitors} ${c.visitorsWord}, ${point.pageviews} ${c.pageViewsWord}`}
                  className="group relative flex-1 min-w-[6px] h-full flex items-end justify-center focus:outline-none"
                >
                  <span
                    className={`w-full rounded-t-[4px] transition-all duration-150 ${
                      val === 0
                        ? "bg-[#d7d0c5]/60 dark:bg-white/10"
                        : isToday || isHovered
                          ? "bg-[#e85a42]"
                          : "bg-[#081827]/80 dark:bg-[#7ab6e8]/80 group-hover:bg-[#e85a42]"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div
            dir="ltr"
            className="mt-2 flex justify-between font-mono text-[10px] text-[#5e6870] dark:text-[#b4c2cc]"
          >
            <span>{data[0]?.label}</span>
            <span>{data[Math.floor(data.length / 2)]?.label}</span>
            <span className="font-semibold text-[#e85a42]">
              {c.today} ({data[data.length - 1]?.label})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  icon,
  entries,
  emptyLabel,
  accentClass = "bg-[#e85a42]",
  renderItemIcon,
  formatName,
}: {
  title: string;
  icon: React.ReactNode;
  entries: CountEntry[];
  emptyLabel: string;
  accentClass?: string;
  renderItemIcon?: (name: string) => React.ReactNode;
  formatName?: (name: string) => string;
}) {
  const maxCount = Math.max(1, ...entries.map((e) => e.count));

  return (
    <section className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-6 min-w-0">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="text-[#e85a42] shrink-0">{icon}</span>
        <h2 className="font-serif text-lg sm:text-xl tracking-tight leading-snug">
          {title}
        </h2>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-[#5e6870] dark:text-[#b4c2cc] py-6 text-center leading-relaxed">
          {emptyLabel}
        </p>
      ) : (
        <ul className="space-y-3">
          {entries.map((entry) => {
            const display = formatName ? formatName(entry.name) : entry.name;
            const widthPct =
              entry.count > 0 ? Math.max(4, (entry.count / maxCount) * 100) : 0;
            return (
              <li key={entry.name} className="space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    {renderItemIcon ? (
                      <span className="shrink-0">
                        {renderItemIcon(entry.name)}
                      </span>
                    ) : null}
                    <span
                      className="truncate font-medium"
                      title={display}
                      dir="auto"
                    >
                      {display}
                    </span>
                  </span>
                  <span
                    dir="ltr"
                    className="shrink-0 font-mono text-xs text-[#5e6870] dark:text-[#b4c2cc]"
                  >
                    <strong className="text-[#081827] dark:text-[#f4f0e8]">
                      {formatNumber(entry.count)}
                    </strong>{" "}
                    ({entry.percent}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#e9e3d8] dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${accentClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function getLinkIcon(name: string) {
  switch (name) {
    case "GitHub":
      return <Github className="h-4 w-4 text-[#081827] dark:text-[#f4f0e8]" />;
    case "WhatsApp":
      return <MessageCircle className="h-4 w-4 text-[#25d366]" />;
    case "Email":
      return <Mail className="h-4 w-4 text-[#e85a42]" />;
    case "CV Download":
      return <Download className="h-4 w-4 text-[#38bdf8]" />;
    default:
      return <ExternalLink className="h-4 w-4" />;
  }
}

export function AnalyticsDashboard({
  initialSummary,
  initialExcluded,
}: {
  initialSummary: AnalyticsSummary;
  initialExcluded: boolean;
}) {
  const router = useRouter();
  const { language, setLanguage } = usePortfolio();
  const isAr = language === "ar";
  const c = dashboardCopy[isAr ? "ar" : "en"];

  const [summary, setSummary] = useState<AnalyticsSummary>(initialSummary);
  const [excluded, setExcluded] = useState<boolean>(initialExcluded);
  const [updatingExclude, setUpdatingExclude] = useState(false);
  const [chartMetric, setChartMetric] = useState<"visitors" | "pageviews">(
    "visitors",
  );
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const localizedSummaryText = useMemo(() => {
    if (!isAr) return summary.dailySummaryText;
    const sourcesList = summary.sources
      .filter((s) => s.count > 0)
      .map((s) => `${c.sourceNames[s.name] ?? s.name} (${s.count})`)
      .join("، ");
    const linkCount = (name: string) =>
      summary.topLinks.find((l) => l.name === name)?.count ?? 0;

    return [
      c.summaryTitle(summary.today.date),
      c.summaryMetrics(
        summary.today.visitors,
        summary.today.pageviews,
        summary.conversion.rate,
      ),
      c.summarySources(sourcesList),
      c.summaryClicks(
        linkCount("GitHub"),
        linkCount("WhatsApp"),
        linkCount("Email"),
        linkCount("CV Download"),
      ),
    ].join("\n");
  }, [c, isAr, summary]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/analytics/stats", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        router.refresh();
        return;
      }
      if (!response.ok) {
        setError(c.refreshError);
        return;
      }
      const next = (await response.json()) as AnalyticsSummary;
      setSummary(next);
    } catch {
      setError(c.networkRefreshError);
    } finally {
      setRefreshing(false);
    }
  }, [c.networkRefreshError, c.refreshError, router]);

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(localizedSummaryText);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = localizedSummaryText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  }

  async function handleToggleExclude() {
    if (updatingExclude) return;
    const next = !excluded;
    setUpdatingExclude(true);
    try {
      const response = await fetch("/api/analytics/exclude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ excluded: next }),
        credentials: "same-origin",
      });
      if (response.status === 401) {
        router.refresh();
        return;
      }
      if (response.ok) {
        const data = (await response.json()) as { excluded: boolean };
        setExcluded(data.excluded);
      }
    } finally {
      setUpdatingExclude(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/analytics/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      router.refresh();
    }
  }

  const visibleAlerts = summary.alerts.filter(
    (alert) => !dismissedAlerts.includes(alert.id),
  );

  const lastUpdated = new Date(summary.generatedAt).toLocaleTimeString(
    isAr ? "ar-EG" : "en-US",
    {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    },
  );

  return (
    <main
      dir={isAr ? "rtl" : "ltr"}
      className="min-h-[100dvh] w-full overflow-x-hidden bg-[#f4f0e8] dark:bg-[#081827] text-[#081827] dark:text-[#f4f0e8] px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8 lg:py-10"
    >
      <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
        {/* Top Bar */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#d7d0c5] dark:border-white/15 pb-5 sm:pb-6">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#e85a42] font-bold flex items-center gap-2">
                <Activity className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {c.privateDashboard} ·{" "}
                  <span dir="ltr">{summary.today.date}</span>
                </span>
              </p>

              {/* Mobile-first compact language toggle aligned at top corner */}
              <button
                type="button"
                onClick={() => setLanguage(isAr ? "en" : "ar")}
                aria-label={c.switchLang}
                className="lg:hidden shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 bg-[#faf7f1] dark:bg-[#102638] px-3 py-1.5 text-xs font-semibold hover:border-[#e85a42] transition-colors"
              >
                <Languages className="h-3.5 w-3.5 text-[#e85a42]" />
                <span>{c.langButton}</span>
              </button>
            </div>

            <h1 className="mt-1.5 font-serif text-2xl sm:text-4xl tracking-tight">
              {c.title}
            </h1>
            <p className="mt-1 text-xs text-[#5e6870] dark:text-[#b4c2cc] flex flex-wrap items-center gap-2">
              <span>
                {c.lastUpdated} <span dir="ltr">{lastUpdated}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                  summary.storageMode === "vercel-ephemeral"
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                    : "border-[#d7d0c5] dark:border-white/15"
                }`}
              >
                {c.storage}:{" "}
                {summary.storageMode === "redis"
                  ? c.storageRedis
                  : summary.storageMode === "vercel-ephemeral"
                    ? c.storageVercelEphemeral
                    : c.storageLocal}
              </span>
            </p>
          </div>

          {/* 2-col grid on mobile, clean row on desktop */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(isAr ? "en" : "ar")}
              aria-label={c.switchLang}
              className="hidden lg:inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 bg-[#faf7f1] dark:bg-[#102638] px-3.5 py-2 text-xs font-semibold hover:border-[#e85a42] transition-colors"
            >
              <Languages className="h-3.5 w-3.5 text-[#e85a42]" />
              <span>{c.langButton}</span>
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 bg-[#faf7f1] dark:bg-[#102638] px-3 py-2 text-xs font-semibold hover:border-[#e85a42] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#34d399] shrink-0" />
                  <span className="truncate">{c.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{c.copySummary}</span>
                </>
              )}
            </button>
            <a
              href="/api/analytics/export"
              download
              className="inline-flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 bg-[#faf7f1] dark:bg-[#102638] px-3 py-2 text-xs font-semibold hover:border-[#e85a42] transition-colors"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{c.exportCsv}</span>
            </a>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 bg-[#faf7f1] dark:bg-[#102638] px-3 py-2 text-xs font-semibold hover:border-[#e85a42] transition-colors disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="truncate">{c.refresh}</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#081827] dark:bg-[#e85a42] text-[#faf7f1] px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{c.signOut}</span>
            </button>
          </div>
        </header>

        {/* Exclude My Device Toggle */}
        <section className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] px-4 py-3.5 sm:px-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${excluded ? "text-[#34d399]" : "text-[#5e6870] dark:text-[#b4c2cc]"}`}
              />
              <span>{c.excludeDeviceTitle}</span>
            </p>
            <p className="text-xs text-[#5e6870] dark:text-[#b4c2cc] mt-0.5 leading-relaxed">
              {excluded ? c.excludeDeviceOn : c.excludeDeviceOff}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={excluded}
            aria-label={c.excludeDeviceTitle}
            disabled={updatingExclude}
            onClick={handleToggleExclude}
            className={`relative inline-flex h-8 w-[74px] shrink-0 items-center rounded-full border transition-colors px-1 disabled:opacity-60 ${
              excluded
                ? "border-[#34d399]/60 bg-[#34d399]/20"
                : "border-[#d7d0c5] dark:border-white/20 bg-[#e9e3d8] dark:bg-white/10"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 rounded-full shadow transition-transform ${
                excluded
                  ? isAr
                    ? "-translate-x-10 bg-[#34d399]"
                    : "translate-x-10 bg-[#34d399]"
                  : "translate-x-0 bg-[#5e6870] dark:bg-[#b4c2cc]"
              }`}
            />
            <span
              className={`pointer-events-none absolute text-[10px] font-mono font-bold uppercase ${
                excluded
                  ? "start-2.5 text-[#0f6a49] dark:text-[#9ef2d2]"
                  : "end-2.5 text-[#5e6870] dark:text-[#b4c2cc]"
              }`}
            >
              {excluded ? c.excludeOnLabel : c.excludeOffLabel}
            </span>
          </button>
        </section>

        {/* Anomaly Alerts */}
        {visibleAlerts.length > 0 && (
          <div className="space-y-2.5" role="status" aria-live="polite">
            {visibleAlerts.map((alert) => {
              const isDrop = alert.kind === "drop";
              return (
                <div
                  key={alert.id}
                  className={`rounded-2xl border px-4 py-3.5 flex items-start justify-between gap-3 ${
                    isDrop
                      ? "border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-100"
                      : "border-[#38bdf8]/50 bg-[#38bdf8]/10 text-[#081827] dark:text-[#e6f4ff]"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {isDrop ? (
                      <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <TrendingUp className="h-5 w-5 text-[#38bdf8] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {isAr
                          ? isDrop
                            ? c.dropAlertTitle
                            : c.spikeAlertTitle
                          : alert.title}
                      </p>
                      <p className="text-xs opacity-85 mt-0.5 leading-relaxed">
                        {alert.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedAlerts((prev) => [...prev, alert.id])
                    }
                    aria-label={c.dismissAlert}
                    className="opacity-60 hover:opacity-100 transition-opacity p-1 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#e85a42]/40 bg-[#e85a42]/10 px-4 py-3 text-xs font-medium text-[#b43722] dark:text-[#ff9c8a]">
            {error}
          </div>
        )}

        {/* Primary KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-[#e85a42]/50 bg-[#081827] text-[#faf7f1] p-4 sm:p-5 shadow-md">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#e85a42]">
              <span>{c.today}</span>
              <Users className="h-4 w-4 shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {formatNumber(summary.today.visitors)}
            </p>
            <p className="mt-2 text-[11px] sm:text-xs text-[#b4c2cc] leading-relaxed">
              <span dir="ltr">{formatNumber(summary.today.pageviews)}</span>{" "}
              {c.pageViews} ·{" "}
              <span dir="ltr">{formatNumber(summary.today.linkClicks)}</span>{" "}
              {c.clicks}
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.last7Days}</span>
              <Calendar className="h-4 w-4 text-[#e85a42] shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {formatNumber(summary.weekly.visitors)}
            </p>
            <p className="mt-2 text-[11px] sm:text-xs text-[#5e6870] dark:text-[#b4c2cc] leading-relaxed">
              <span dir="ltr">{formatNumber(summary.weekly.pageviews)}</span>{" "}
              {c.pageViews} ·{" "}
              <span dir="ltr">{formatNumber(summary.weekly.linkClicks)}</span>{" "}
              {c.clicks}
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.last30Days}</span>
              <TrendingUp className="h-4 w-4 text-[#e85a42] shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {formatNumber(summary.monthly.visitors)}
            </p>
            <p className="mt-2 text-[11px] sm:text-xs text-[#5e6870] dark:text-[#b4c2cc] leading-relaxed">
              <span dir="ltr">{formatNumber(summary.monthly.pageviews)}</span>{" "}
              {c.pageViews} ·{" "}
              <span dir="ltr">{formatNumber(summary.monthly.linkClicks)}</span>{" "}
              {c.clicks}
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span className="truncate">{c.linkClicks30d}</span>
              <MousePointerClick className="h-4 w-4 text-[#e85a42] shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {formatNumber(summary.monthly.linkClicks)}
            </p>
            <p className="mt-2 text-[11px] sm:text-xs text-[#5e6870] dark:text-[#b4c2cc] leading-relaxed">
              <span dir="ltr">{formatNumber(summary.allTime.visitors)}</span>{" "}
              {c.allTimeVisitors}
            </p>
          </div>
        </section>

        {/* Conversion, Time on Page, Bounce Rate & New vs Returning */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.conversionRate}</span>
              <Target className="h-4 w-4 text-[#e85a42] shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {summary.conversion.rate}%
            </p>
            <p className="mt-2 text-[11px] text-[#5e6870] dark:text-[#b4c2cc]">
              {c.waShort} <span dir="ltr">{summary.conversion.whatsappRate}%</span>{" "}
              · {c.emailShort}{" "}
              <span dir="ltr">{summary.conversion.emailRate}%</span> ·{" "}
              {c.cvShort} <span dir="ltr">{summary.conversion.cvRate}%</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.avgTimeOnPage}</span>
              <Clock className="h-4 w-4 text-[#38bdf8] shrink-0" />
            </div>
            <p className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {formatDuration(summary.engagement.avgTimeOnPageSec, isAr)}
            </p>
            <p className="mt-2 text-xs text-[#5e6870] dark:text-[#b4c2cc]">
              {c.basedOn}{" "}
              <span dir="ltr">
                {formatNumber(summary.engagement.sampleCount)}
              </span>{" "}
              {summary.engagement.sampleCount === 1 ? c.visit : c.visits}
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.bounceRate}</span>
              <Activity className="h-4 w-4 text-[#a78bfa] shrink-0" />
            </div>
            <p dir="ltr" className="mt-2.5 sm:mt-3 font-serif text-3xl sm:text-4xl leading-none">
              {summary.engagement.bounceRate}%
            </p>
            <p className="mt-2 text-xs text-[#5e6870] dark:text-[#b4c2cc]">
              {c.bounceHint}
            </p>
          </div>

          <div className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-5">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc]">
              <span>{c.newVsReturning}</span>
              <UserCheck className="h-4 w-4 text-[#34d399] shrink-0" />
            </div>
            <div className="mt-2.5 sm:mt-3 flex flex-wrap items-baseline gap-2">
              <span dir="ltr" className="font-serif text-3xl leading-none">
                {summary.audienceSplit.newPercent}%
              </span>
              <span className="text-xs text-[#5e6870] dark:text-[#b4c2cc]">
                {c.newLabel} ·{" "}
                <span dir="ltr">{summary.audienceSplit.returningPercent}%</span>{" "}
                {c.returningLabel}
              </span>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-[#e9e3d8] dark:bg-white/10 overflow-hidden flex">
              <div
                className="h-full bg-[#34d399]"
                style={{ width: `${summary.audienceSplit.newPercent}%` }}
                title={`${c.newLabel}: ${summary.audienceSplit.newVisitors}`}
              />
              <div
                className="h-full bg-[#38bdf8]"
                style={{ width: `${summary.audienceSplit.returningPercent}%` }}
                title={`${c.returningLabel}: ${summary.audienceSplit.returningVisitors}`}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#5e6870] dark:text-[#b4c2cc]">
              <span dir="ltr">
                {formatNumber(summary.audienceSplit.newVisitors)}
              </span>{" "}
              {c.newLabel} ·{" "}
              <span dir="ltr">
                {formatNumber(summary.audienceSplit.returningVisitors)}
              </span>{" "}
              {c.returningLabel}
            </p>
          </div>
        </section>

        {/* 30-day Chart */}
        <section className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-4 sm:p-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-[#e85a42] shrink-0" />
              <h2 className="font-serif text-xl sm:text-2xl tracking-tight">
                {c.last30Days}
              </h2>
            </div>

            <div
              className="inline-flex rounded-full border border-[#d7d0c5] dark:border-white/20 p-1 text-xs"
              role="group"
              aria-label={c.chartMetricAria}
            >
              <button
                type="button"
                onClick={() => setChartMetric("visitors")}
                className={`rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                  chartMetric === "visitors"
                    ? "bg-[#081827] dark:bg-[#e85a42] text-[#faf7f1]"
                    : "text-[#5e6870] dark:text-[#b4c2cc]"
                }`}
              >
                {c.visitors}
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("pageviews")}
                className={`rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                  chartMetric === "pageviews"
                    ? "bg-[#081827] dark:bg-[#e85a42] text-[#faf7f1]"
                    : "text-[#5e6870] dark:text-[#b4c2cc]"
                }`}
              >
                {c.pageViewsTab}
              </button>
            </div>
          </div>

          <Last30DaysChart
            data={summary.last30Days}
            metric={chartMetric}
            isAr={isAr}
          />
        </section>

        {/* Sources & Top Referrer Pages */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <BreakdownCard
            title={c.trafficSources}
            icon={<Compass className="h-5 w-5" />}
            entries={summary.sources}
            emptyLabel={c.noDataYet}
            accentClass="bg-[#e85a42]"
            formatName={(name) => c.sourceNames[name] ?? name}
          />
          <BreakdownCard
            title={c.topReferrers}
            icon={<Link2 className="h-5 w-5" />}
            entries={summary.topReferrers}
            emptyLabel={c.topReferrersEmpty}
            accentClass="bg-[#38bdf8]"
          />
        </div>

        {/* Most Clicked Links & Pages */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <BreakdownCard
            title={c.mostClickedLinks}
            icon={<MousePointerClick className="h-5 w-5" />}
            entries={summary.topLinks}
            emptyLabel={c.noDataYet}
            accentClass="bg-[#081827] dark:bg-[#7ab6e8]"
            renderItemIcon={getLinkIcon}
            formatName={(name) => c.linkNames[name] ?? name}
          />
          <BreakdownCard
            title={c.mostViewedPages}
            icon={<FileText className="h-5 w-5" />}
            entries={summary.topPages}
            emptyLabel={c.mostViewedPagesEmpty}
            accentClass="bg-[#38bdf8]"
          />
        </div>

        {/* Projects */}
        <BreakdownCard
          title={c.mostViewedProjects}
          icon={<FolderKanban className="h-5 w-5" />}
          entries={summary.topProjects}
          emptyLabel={c.mostViewedProjectsEmpty}
          accentClass="bg-[#34d399]"
        />

        {/* Country, Device, Browser */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <BreakdownCard
            title={c.countries}
            icon={<Globe className="h-5 w-5" />}
            entries={summary.countries}
            emptyLabel={c.noDataYet}
            accentClass="bg-[#a78bfa]"
          />
          <BreakdownCard
            title={c.devices}
            icon={<Monitor className="h-5 w-5" />}
            entries={summary.devices}
            emptyLabel={c.noDataYet}
            accentClass="bg-[#081827] dark:bg-[#38bdf8]"
            formatName={(name) => c.deviceNames[name] ?? name}
          />
          <BreakdownCard
            title={c.browsers}
            icon={<Compass className="h-5 w-5" />}
            entries={summary.browsers}
            emptyLabel={c.noDataYet}
            accentClass="bg-[#e85a42]"
          />
        </div>

        {/* Privacy Notice Footer */}
        <footer className="rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5e6870] dark:text-[#b4c2cc]">
          <span className="flex items-start sm:items-center gap-2 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-[#e85a42] shrink-0 mt-0.5 sm:mt-0" />
            <span>{c.privacyFooter}</span>
          </span>
          <span className="font-mono text-[10px] shrink-0">
            {c.privacyFooterNote}
          </span>
        </footer>
      </div>
    </main>
  );
}
