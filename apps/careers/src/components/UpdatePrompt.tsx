"use client";

import { useEffect, useState } from "react";

// How often an open tab checks for a new release, besides whenever it comes back into view
const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const RUNNING_BUILD = process.env.NEXT_PUBLIC_BUILD_ID;

interface VersionResponse {
  buildId: string | null;
}

/**
 * Shows a small "new version" bar once a newer release is live, so people pick up
 * fixes without losing what they were typing. It never reloads the page by itself.
 */
export function UpdatePrompt() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!RUNNING_BUILD || updateReady) return;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { buildId }: VersionResponse = await res.json();
        if (buildId && buildId !== RUNNING_BUILD) setUpdateReady(true);
      } catch {
        // Offline or mid-deploy: try again on the next check
      }
    };

    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [updateReady]);

  if (!updateReady) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-4 z-[60] mx-auto flex w-[calc(100%-2rem)] max-w-md items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white/95 px-4 py-3 text-[14px] text-ink shadow-[0_8px_30px_rgba(0,0,0,0.12)] backdrop-blur-xl"
    >
      <span>A new version is ready.</span>
      <button type="button" onClick={() => window.location.reload()} className="btn btn-primary h-8 px-3">
        Refresh
      </button>
    </div>
  );
}
