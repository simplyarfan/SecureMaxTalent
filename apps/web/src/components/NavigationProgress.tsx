"use client";

import { useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";

/**
 * Global navigation progress bar — zero React state.
 *
 * Uses direct DOM manipulation via refs so that the pushState
 * interceptor never triggers React state updates.  This avoids the
 * "useInsertionEffect must not schedule updates" error that Next.js
 * causes when it calls history.pushState inside useInsertionEffect.
 */
export function NavigationProgress() {
  const pathname = usePathname();

  const containerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const prevPathRef = useRef(pathname);
  const activeRef = useRef(false);
  const progressRef = useRef(0);

  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── helpers (pure DOM, no setState) ── */

  const clearTimers = useCallback(() => {
    if (tickerRef.current) { clearInterval(tickerRef.current); tickerRef.current = null; }
    if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null; }
    if (safetyTimerRef.current) { clearTimeout(safetyTimerRef.current); safetyTimerRef.current = null; }
  }, []);

  const setBar = useCallback((pct: number) => {
    progressRef.current = pct;
    if (barRef.current) {
      barRef.current.style.width = `${pct}%`;
      barRef.current.style.transitionDuration = pct === 100 ? "150ms" : "250ms";
    }
  }, []);

  const show = useCallback(() => {
    if (containerRef.current) containerRef.current.style.display = "block";
  }, []);

  const hide = useCallback(() => {
    if (containerRef.current) containerRef.current.style.display = "none";
  }, []);

  const complete = useCallback(() => {
    clearTimers();
    setBar(100);
    activeRef.current = false;
    hideTimerRef.current = setTimeout(() => {
      hide();
      setBar(0);
    }, 200);
  }, [clearTimers, setBar, hide]);

  const start = useCallback(() => {
    if (activeRef.current) return; // already running
    clearTimers();
    activeRef.current = true;
    show();
    setBar(25);

    let current = 25;
    tickerRef.current = setInterval(() => {
      const inc =
        current < 50
          ? Math.random() * 12
          : current < 80
            ? Math.random() * 5
            : Math.random() * 1.5;
      current = Math.min(current + inc, 92);
      setBar(current);
    }, 400);

    safetyTimerRef.current = setTimeout(complete, 8000);
  }, [clearTimers, show, setBar, complete]);

  /* ── Complete when the pathname actually changes ── */

  useEffect(() => {
    if (prevPathRef.current !== pathname && activeRef.current) {
      complete();
    }
    prevPathRef.current = pathname;
  }, [pathname, complete]);

  /* ── Intercept <a> link clicks ── */

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("http")
      ) return;

      const hrefPath = href.split("?")[0];
      if (hrefPath === pathname) return;

      start();
    };

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [pathname, start]);

  /* ── Intercept history.pushState (router.push) ── */

  useEffect(() => {
    const originalPushState = history.pushState.bind(history);

    history.pushState = function (state: unknown, title: string, url?: string | URL | null) {
      if (url) {
        const newPath = String(url).split("?")[0];
        if (newPath !== prevPathRef.current) {
          // Safe: start() only touches refs + DOM, no React state.
          start();
        }
      }
      return originalPushState(state, title, url);
    };

    return () => {
      history.pushState = originalPushState;
    };
  }, [start]);

  /* ── Cleanup on unmount ── */

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  /* ── Render (always mounted, hidden via display:none) ── */

  return (
    <div
      ref={containerRef}
      className="fixed top-0 left-0 right-0 z-[100] h-[3px] pointer-events-none"
      style={{ display: "none" }}
    >
      <div
        ref={barRef}
        className="h-full bg-primary transition-all ease-out"
        style={{ width: "0%", transitionDuration: "250ms" }}
      />
    </div>
  );
}
