"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

/** Shown when a careers page fails to render. Offers a retry and a way home. */
export default function CareersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Careers Error]", error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-white px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-sm text-ink-muted">Something went wrong</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">We couldn&apos;t load this page.</h1>
        <p className="mt-3 text-base text-ink-muted">
          Please try again. If it keeps happening, come back in a few minutes.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={reset} className="btn-accent inline-flex items-center gap-2 px-5 py-3">
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
          <Link href="/" className="btn-secondary px-5 py-3">
            Careers home
          </Link>
        </div>
      </div>
    </main>
  );
}
