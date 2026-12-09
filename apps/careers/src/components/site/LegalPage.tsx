import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

interface LegalPageProps {
  title: string;
  updated: string;
  /** Section anchors for the contents list, in page order */
  contents: { id: string; label: string }[];
  children: React.ReactNode;
}

/**
 * Shared frame for privacy and terms: site header, a sticky contents list on wide
 * screens and a readable text column.
 */
export function LegalPage({ title, updated, contents, children }: LegalPageProps) {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <div className="mx-auto max-w-[1120px] px-5 pb-24 pt-12 sm:px-8 lg:pt-16">
        <Link href="/" className="inline-flex items-center gap-1.5 text-[14px] text-ink-muted transition-colors hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Careers
        </Link>
        <h1 className="mt-6 text-[40px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[52px]">{title}</h1>
        <p className="mt-3 text-[15px] text-ink-muted">Last updated {updated}</p>

        <div className="mt-12 grid gap-12 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24">
              <p className="eyebrow mb-3">On this page</p>
              <ol className="space-y-2 border-l border-line">
                {contents.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="-ml-px block border-l border-transparent pl-4 text-[14px] text-ink-muted transition-colors hover:border-ink hover:text-ink"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>
          <article className="legal-body max-w-[680px]">{children}</article>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
