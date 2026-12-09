import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

export const metadata = {
  title: "Page not found | SecureMax Careers",
};

/** Branded 404 for the careers site, e.g. a closed or mistyped job link. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <main className="flex flex-1 items-center">
        <div className="mx-auto w-full max-w-2xl px-6 py-24 text-center">
          <p className="font-mono text-sm text-ink-muted">404</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            This page isn&apos;t here.
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base text-ink-muted">
            The link may be old, or the role may have closed. Our open roles are listed on the careers page.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/#roles" className="btn-accent inline-flex items-center gap-2 px-5 py-3">
              See open roles
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/portal" className="btn-secondary px-5 py-3">
              Candidate portal
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
