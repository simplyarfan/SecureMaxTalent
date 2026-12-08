"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { clsx } from "clsx";
import { companyLinks } from "@/lib/site";

interface SiteHeaderProps {
  /** Show "My portal" instead of "Sign in" when the candidate is signed in */
  isLoggedIn?: boolean;
}

const navLinks = [
  { label: "Open roles", href: "/#roles" },
  { label: "Life at SecureMax", href: companyLinks.life, external: true },
  { label: "About us", href: companyLinks.about, external: true },
];

/**
 * Public site header. Matches the company website: light bar, logo on the left,
 * quiet text links and a black call to action.
 */
export function SiteHeader({ isLoggedIn = false }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/90 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-[72px] max-w-content items-center justify-between gap-6 px-5 sm:px-8 lg:px-12">
        <Link href="/" className="flex items-center gap-3" aria-label="SecureMax Careers home">
          <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[150px] sm:w-[170px]" />
          <span className="hidden border-l border-line pl-3 font-mono text-eyebrow text-ink-muted sm:inline">Careers</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {navLinks.map((l) =>
            l.external ? (
              <a
                key={l.label}
                href={l.href}
                className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-[14.5px] font-medium text-ink transition-colors hover:bg-surface"
              >
                {l.label}
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden />
              </a>
            ) : (
              <Link
                key={l.label}
                href={l.href}
                className={clsx(
                  "inline-flex h-10 items-center rounded-lg px-3 text-[14.5px] font-medium transition-colors hover:bg-surface",
                  pathname === "/" ? "text-primary-700" : "text-ink"
                )}
              >
                {l.label}
              </Link>
            )
          )}
          <Link href={isLoggedIn ? "/portal" : "/portal/login"} className="btn-primary ml-4 h-10 px-4 text-[14.5px]">
            {isLoggedIn ? "My portal" : "Sign in"}
          </Link>
        </nav>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">Menu</span>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Main" className="border-t border-line bg-white px-5 pb-5 pt-2 md:hidden">
          {navLinks.map((l) => (
            <a
              key={l.label}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between border-b border-line py-3.5 text-[15px] font-medium text-ink"
            >
              {l.label}
              {l.external && <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden />}
            </a>
          ))}
          <Link href={isLoggedIn ? "/portal" : "/portal/login"} className="btn-primary mt-4 w-full">
            {isLoggedIn ? "My portal" : "Sign in"}
          </Link>
        </nav>
      )}
    </header>
  );
}
