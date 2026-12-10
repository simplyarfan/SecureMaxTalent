"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";

export default function CommunitiesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Communities Error]", error);
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-8">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-primary/[0.08] mb-4">
          <AlertCircle className="w-6 h-6 text-primary" />
        </div>
        <h2 className="text-lg font-semibold text-ink mb-2">
          Failed to load communities
        </h2>
        <p className="text-sm text-ink-muted mb-6">
          An error occurred while loading the communities page. Please try again.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={reset}
            className="btn btn-primary"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
          <Link
            href="/dashboard"
            className="btn btn-secondary"
          >
            <Home className="w-4 h-4" />
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
