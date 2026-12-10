import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Page not found | SecureMax Talent",
};

/**
 * HR app 404. The dashboard link sends signed-out visitors to the sign-in page
 * through the middleware, so no client-side auth check is needed here.
 */
export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface/60 px-6">
      <div className="max-w-md text-center">
        <img src="/brand/securemax-logo.svg" alt="SecureMax" width={150} height={29} className="mx-auto mb-10 h-auto w-[140px]" />
        <p className="font-mono text-sm text-ink-muted">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">This page isn&apos;t here.</h1>
        <p className="mt-3 text-base text-ink-muted">
          The link may be old, or the record may have been removed or belong to another team.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="btn btn-primary btn-lg"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
          <Link
            href="/dashboard/candidates"
            className="btn btn-secondary btn-lg"
          >
            Candidates
          </Link>
        </div>
      </div>
    </main>
  );
}
