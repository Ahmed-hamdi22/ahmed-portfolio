"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Languages,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { usePortfolio } from "@/components/providers/PortfolioProvider";
import { dashboardCopy } from "@/lib/analytics/i18n";

export function AnalyticsLogin({ configured }: { configured: boolean }) {
  const router = useRouter();
  const { language, setLanguage } = usePortfolio();
  const isAr = language === "ar";
  const c = dashboardCopy[isAr ? "ar" : "en"];

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || submitting || !password.trim()) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/analytics/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
      });

      if (response.ok) {
        setPassword("");
        router.refresh();
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        remainingAttempts?: number;
      };

      if (
        response.status === 401 &&
        typeof data.remainingAttempts === "number"
      ) {
        setError(
          `${c.invalidPassword} ${c.attemptsLeft(data.remainingAttempts)}`,
        );
      } else {
        setError(data.error || c.signInFailed);
      }
    } catch {
      setError(c.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      dir={isAr ? "rtl" : "ltr"}
      className="min-h-[100dvh] w-full bg-[#f4f0e8] dark:bg-[#081827] text-[#081827] dark:text-[#f4f0e8] flex items-center justify-center p-4 sm:p-6 overflow-x-hidden"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#d7d0c5] dark:border-white/15 bg-[#faf7f1] dark:bg-[#102638] p-5 sm:p-8 shadow-xl shadow-[#081827]/5">
        <div className="flex items-start justify-between gap-3 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 shrink-0 rounded-xl bg-[#081827] dark:bg-[#e85a42] text-[#faf7f1] flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#e85a42] font-bold">
                {c.privateAccess}
              </p>
              <h1 className="font-serif text-xl sm:text-2xl leading-tight tracking-tight">
                {c.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLanguage(isAr ? "en" : "ar")}
            aria-label={c.switchLang}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#d7d0c5] dark:border-white/20 px-3 py-1.5 text-xs font-semibold hover:border-[#e85a42] transition-colors"
          >
            <Languages className="h-3.5 w-3.5 text-[#e85a42]" />
            <span>{c.langButton}</span>
          </button>
        </div>

        <p className="text-sm text-[#5e6870] dark:text-[#b4c2cc] leading-relaxed mb-6">
          {c.loginSubtitle}
        </p>

        {!configured && (
          <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm flex gap-3 items-start">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                {c.passwordNotConfigured}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-800/90 dark:text-amber-200/80 break-words">
                {c.passwordNotConfiguredBody}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="analytics-password"
              className="block text-xs font-mono uppercase tracking-[0.08em] text-[#5e6870] dark:text-[#b4c2cc] mb-2"
            >
              {c.dashboardPassword}
            </label>
            <div className="relative">
              <input
                id="analytics-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!configured || submitting}
                placeholder={c.enterPassword}
                className="w-full rounded-xl border border-[#d7d0c5] dark:border-white/20 bg-white dark:bg-[#081827] ps-4 pe-11 py-3 text-sm outline-none focus:border-[#e85a42] focus:ring-2 focus:ring-[#e85a42]/20 disabled:opacity-50"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? c.hidePassword : c.showPassword}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-[#5e6870] dark:text-[#b4c2cc] hover:text-[#e85a42] transition-colors p-1"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#e85a42]/40 bg-[#e85a42]/10 px-3.5 py-2.5 text-xs font-medium text-[#b43722] dark:text-[#ff9c8a]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!configured || submitting || !password.trim()}
            className="w-full min-h-[44px] rounded-xl bg-[#081827] dark:bg-[#e85a42] text-[#faf7f1] py-3 px-4 text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {submitting ? c.verifying : c.unlockDashboard}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#d7d0c5] dark:border-white/10 flex items-start gap-2 text-xs text-[#5e6870] dark:text-[#b4c2cc]">
          <ShieldCheck className="h-4 w-4 text-[#e85a42] shrink-0 mt-0.5" />
          <span className="leading-relaxed">{c.securityBadge}</span>
        </div>
      </div>
    </main>
  );
}
