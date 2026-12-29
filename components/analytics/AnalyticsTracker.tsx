"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { ClickLinkType } from "@/lib/analytics/types";

const COLLECT_ENDPOINT = "/api/analytics/collect";
const RETURNING_FLAG_KEY = "ah_visited";

function isPrivacyOptOut(): boolean {
  if (typeof navigator === "undefined") return false;
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean })
    .globalPrivacyControl;
  return navigator.doNotTrack === "1" || gpc === true;
}

function sendEvent(payload: Record<string, unknown>) {
  if (isPrivacyOptOut()) return;
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(COLLECT_ENDPOINT, blob)) {
        return;
      }
    }
    void fetch(COLLECT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt the user experience.
  }
}

/**
 * Privacy-first returning visitor check: stores only a boolean flag "1"
 * with no user ID, no cookie, and no cross-site tracking.
 */
function detectReturningVisitor(): boolean {
  if (isPrivacyOptOut() || typeof window === "undefined") return false;
  try {
    const seen = window.localStorage.getItem(RETURNING_FLAG_KEY) === "1";
    if (!seen) {
      window.localStorage.setItem(RETURNING_FLAG_KEY, "1");
    }
    return seen;
  } catch {
    return false;
  }
}

function classifyClickedLink(anchor: HTMLAnchorElement): ClickLinkType | null {
  const rawHref = (anchor.getAttribute("href") ?? "").trim().toLowerCase();
  if (!rawHref) return null;
  if (rawHref.startsWith("mailto:")) return "Email";
  if (rawHref.includes("cv.pdf")) return "CV Download";
  if (
    rawHref.includes("wa.me/") ||
    rawHref.includes("api.whatsapp.com") ||
    rawHref.includes("whatsapp.com/")
  ) {
    return "WhatsApp";
  }
  if (rawHref.includes("github.com")) return "GitHub";
  return null;
}

export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);
  const viewedProjects = useRef<Set<string>>(new Set());
  const interactedRef = useRef(false);

  // 1. Track page views across home and every route.
  useEffect(() => {
    if (!pathname || pathname.startsWith("/analytics")) return;
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;
    interactedRef.current = false;

    const returning = detectReturningVisitor();
    let utmSource = "";
    try {
      utmSource =
        new URLSearchParams(window.location.search).get("utm_source") ?? "";
    } catch {
      utmSource = "";
    }

    sendEvent({
      type: "pageview",
      path: pathname,
      referrer: document.referrer || "",
      returning,
      ...(utmSource ? { utmSource } : {}),
    });
  }, [pathname]);

  // 2. Track active time on page & bounce rate without storing any personal data.
  useEffect(() => {
    if (!pathname || pathname.startsWith("/analytics")) return;
    if (isPrivacyOptOut()) return;

    const startedAt = Date.now();
    let sent = false;

    const handleScroll = () => {
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0 && window.scrollY / docHeight >= 0.25) {
        interactedRef.current = true;
      }
    };

    const flushEngagement = () => {
      if (sent) return;
      sent = true;
      const durationSec = Math.max(
        0,
        Math.min(1800, Math.round((Date.now() - startedAt) / 1000)),
      );
      const engaged = interactedRef.current || durationSec >= 10;
      sendEvent({
        type: "engagement",
        path: pathname,
        durationSec,
        engaged,
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushEngagement();
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flushEngagement);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flushEngagement);
    };
  }, [pathname]);

  // 3. Track project card views using IntersectionObserver without touching card markup.
  useEffect(() => {
    if (!pathname || pathname.startsWith("/analytics")) return;
    if (typeof IntersectionObserver === "undefined") return;

    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(".project-card"),
    );
    if (cards.length === 0) return;

    const timers = new Map<Element, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const title = entry.target
            .querySelector("h3")
            ?.textContent?.trim();
          if (!title || viewedProjects.current.has(title)) continue;

          if (entry.isIntersecting) {
            if (!timers.has(entry.target)) {
              const timerId = window.setTimeout(() => {
                viewedProjects.current.add(title);
                interactedRef.current = true;
                observer.unobserve(entry.target);
                sendEvent({
                  type: "project_view",
                  path: pathname,
                  project: title,
                });
              }, 900);
              timers.set(entry.target, timerId);
            }
          } else {
            const existing = timers.get(entry.target);
            if (existing !== undefined) {
              window.clearTimeout(existing);
              timers.delete(entry.target);
            }
          }
        }
      },
      { threshold: 0.45 },
    );

    for (const card of cards) observer.observe(card);

    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      observer.disconnect();
    };
  }, [pathname]);

  // 4. Track GitHub, WhatsApp, Email, and CV Download clicks via event delegation.
  useEffect(() => {
    if (!pathname || pathname.startsWith("/analytics")) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;

      const link = classifyClickedLink(anchor);
      if (!link) return;

      interactedRef.current = true;

      const projectTitle = anchor
        .closest(".project-card")
        ?.querySelector("h3")
        ?.textContent?.trim();

      sendEvent({
        type: "link_click",
        path: pathname,
        link,
        ...(projectTitle ? { project: projectTitle } : {}),
      });
    };

    document.addEventListener("click", handleClick, { capture: true });
    return () => {
      document.removeEventListener("click", handleClick, { capture: true });
    };
  }, [pathname]);

  return null;
}
