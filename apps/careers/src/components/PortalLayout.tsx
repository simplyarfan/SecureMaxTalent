"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  LogOut,
  Settings,
  User,
  LayoutDashboard,
  Briefcase,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsUpDown,
  ArrowUpRight,
} from "lucide-react";
import { clsx } from "clsx";
import { NotificationsBell } from "./NotificationsBell";
import type { LucideIcon } from "lucide-react";

interface PortalLayoutProps {
  children: React.ReactNode;
}

interface PortalUser {
  fullName: string;
  email: string;
  avatarUrl?: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/portal", label: "Applications", icon: LayoutDashboard },
  { href: "/portal/jobs", label: "Browse jobs", icon: Briefcase },
  { href: "/portal/my-profile", label: "My profile", icon: User },
];

const COLLAPSED_KEY = "portal-sidebar:collapsed";
/** Matches the drawer-slide-out animation in globals.css */
const DRAWER_CLOSE_MS = 260;

function isActivePath(pathname: string, href: string) {
  if (href === "/portal") return pathname === "/portal";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name?: string) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

/** Whether the desktop sidebar is shrunk to icons. Remembered per browser.
 *  `ready` turns true one frame after the saved choice is applied, so the page
 *  doesn't play the collapse animation on load. */
function useCollapsed(): [boolean, () => void, boolean] {
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
    const frame = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }, []);
  return [collapsed, toggle, ready];
}

// Same motion as the Talent app: quick start, long soft landing (the iOS sheet curve)
const SIDEBAR_EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

/** Text beside an icon: always mounted so nothing reflows, it only fades.
 *  It fades out fast when collapsing and back in slightly late when expanding,
 *  so it never shows squashed against the moving edge. */
function fadeLabel(hidden: boolean): string {
  return clsx(
    "whitespace-nowrap transition-opacity motion-reduce:transition-none",
    hidden ? "pointer-events-none opacity-0 duration-100" : "opacity-100 duration-200 delay-100"
  );
}

function AccountMenu({ user, compact, pushDown, onNavigate }: { user?: PortalUser; compact: boolean; pushDown: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    setSigningOut(true);
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
    router.refresh();
  };

  return (
    <div ref={ref} className={clsx("relative border-t border-white/10 pt-3", pushDown && "mt-auto")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        title={compact ? user?.fullName : undefined}
        className={clsx(
          "flex w-full items-center rounded-lg text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
          "gap-2.5 px-[6px] py-1.5",
          open && "bg-white/[0.06]"
        )}
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[#3a3a42] text-xs font-semibold text-white">
          {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(user?.fullName)}
        </span>
        <span className={clsx("flex min-w-0 flex-1 items-center gap-2.5", fadeLabel(compact))}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-medium text-white">{user?.fullName ?? "Loading…"}</span>
            <span className="block truncate text-[12px] text-[#9a9aa3]">Candidate</span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#9a9aa3]" aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute bottom-full z-50 mb-2 rounded-xl border border-white/10 bg-[#1c1c21]/95 p-1 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl",
            compact ? "left-0 w-[220px]" : "left-0 right-0"
          )}
        >
          <div className="px-3 pb-2 pt-2.5">
            <p className="truncate text-[13.5px] font-medium text-white">{user?.fullName}</p>
            <p className="truncate text-[12.5px] text-[#9a9aa3]">{user?.email}</p>
          </div>
          <div className="my-1 border-t border-white/10" />
          <Link
            role="menuitem"
            href="/portal/profile"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] text-white/90 hover:bg-white/[0.08] hover:text-white"
          >
            <Settings className="h-4 w-4 text-[#9a9aa3]" aria-hidden="true" /> Account settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] text-white/90 hover:bg-white/[0.08] hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 text-[#9a9aa3]" aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}

function PortalSidebar({ variant = "desktop", onNavigate }: { variant?: "desktop" | "mobile"; onNavigate?: () => void }) {
  const pathname = usePathname() || "";
  const [collapsed, toggleCollapsed, ready] = useCollapsed();
  const compact = variant === "desktop" && collapsed;
  const { data } = useSWR<{ success: boolean; data: PortalUser }>("/api/portal/auth/me", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });
  const user = data?.data;

  return (
    <nav
      aria-label="Candidate portal"
      className={clsx(
        // Icons keep the same x position in both widths; only the width and the labels animate
        "flex h-full flex-col overflow-x-clip px-3 py-5 text-white",
        ready && clsx("transition-[width] duration-300 motion-reduce:transition-none", SIDEBAR_EASE),
        variant === "desktop"
          ? "relative rounded-[22px] border border-white/[0.08] bg-[rgba(13,13,17,0.9)] shadow-[0_24px_60px_-24px_rgba(11,11,15,0.6),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl backdrop-saturate-150"
          : "bg-ink",
        compact ? "w-[72px]" : "w-[232px]"
      )}
    >
      <Link
        href="/portal"
        onClick={onNavigate}
        aria-label="Candidate portal home"
        className="mb-6 flex h-10 items-center gap-1 px-2"
      >
        {/* The mark never moves or resizes; only the wordmark fades beside it */}
        <img src="/brand/securemax-logomark.svg" alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
        <span aria-hidden="true" className={clsx("block w-[139px] shrink-0 overflow-hidden", fadeLabel(compact))}>
          <img src="/brand/securemax-logo-white.svg" alt="" width={171} height={33} className="-ml-8 h-auto w-[171px] max-w-none" />
        </span>
      </Link>

      <p
        aria-hidden={compact}
        className={clsx("mb-1.5 px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a9aa3]", fadeLabel(compact))}
      >
        Candidate portal
      </p>

      <div className="flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={compact ? item.label : undefined}
              aria-label={compact ? item.label : undefined}
              className={clsx(
                "relative flex items-center rounded-lg text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
                "h-10 gap-3 px-[15px]",
                active
                  ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  : "text-[#c6c6cd] hover:bg-white/[0.05] hover:text-white"
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className={fadeLabel(compact)}>{item.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -left-3 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_12px_rgba(227,27,35,0.6)]"
                />
              )}
            </Link>
          );
        })}
      </div>

      {variant === "desktop" && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
          title={compact ? "Expand sidebar" : "Collapse sidebar"}
          className="mb-3 mt-auto flex h-9 items-center gap-3 rounded-lg px-[15px] text-[13px] text-[#9a9aa3] transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <span className="relative h-[18px] w-[18px] shrink-0">
            <PanelLeftClose
              className={clsx("absolute inset-0 h-[18px] w-[18px] transition-opacity duration-200", compact && "opacity-0")}
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <PanelLeftOpen
              className={clsx("absolute inset-0 h-[18px] w-[18px] transition-opacity duration-200", !compact && "opacity-0")}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </span>
          <span className={fadeLabel(compact)}>Collapse</span>
        </button>
      )}

      <AccountMenu user={user} compact={compact} pushDown={variant !== "desktop"} onNavigate={onNavigate} />
    </nav>
  );
}

function PortalFooter() {
  const links = [
    { href: "/legal/privacy", label: "Privacy policy" },
    { href: "/legal/terms", label: "Terms of use" },
  ];
  return (
    <footer className="mt-auto px-5 pb-6 sm:px-8 lg:px-12">
      <div className="mx-auto flex max-w-content flex-col gap-4 border-t border-line pt-6 text-[13px] text-ink-muted sm:flex-row sm:items-center sm:justify-between">
        <p>&copy; {new Date().getFullYear()} SecureMax · Riyadh, Saudi Arabia</p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-ink transition-colors hover:text-primary"
          >
            Open roles
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const pathname = usePathname();
  // "closing" keeps the drawer mounted while it slides away
  const [drawer, setDrawer] = useState<"closed" | "open" | "closing">("closed");
  const mobileOpen = drawer === "open";
  const closeTimer = useRef<number | null>(null);

  const openDrawer = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setDrawer("open");
  };
  const closeDrawer = useCallback(() => {
    setDrawer((d) => (d === "closed" ? d : "closing"));
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setDrawer("closed"), DRAWER_CLOSE_MS);
  }, []);

  useEffect(() => closeDrawer(), [pathname, closeDrawer]);
  useEffect(() => {
    if (drawer !== "open") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDrawer();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer, closeDrawer]);
  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  return (
    <div className="flex min-h-screen bg-surface/60">
      {/* Floating glass sidebar on large screens; a drawer on small ones */}
      <aside className="sticky top-0 hidden h-screen shrink-0 p-3 pr-0 lg:block">
        <div className="relative h-full">
          <PortalSidebar />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-md lg:px-8">
          <button
            type="button"
            onClick={openDrawer}
            className="btn-ghost w-10 px-0 lg:hidden"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            aria-controls="portal-mobile-nav"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/portal" className="lg:hidden" aria-label="Candidate portal home">
            <img src="/brand/securemax-logo.svg" alt="SecureMax" width={130} height={25} className="h-auto w-[130px]" />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
          </div>
        </header>

        {/* min-w-0 lets the page shrink beside the sidebar instead of scrolling sideways */}
        <main className="min-w-0 flex-1">{children}</main>

        <PortalFooter />
      </div>

      {drawer !== "closed" && (
        <div id="portal-mobile-nav" className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={closeDrawer}
            className={clsx("absolute inset-0 bg-ink/40 backdrop-blur-[2px]", drawer === "closing" ? "drawer-fade-out" : "drawer-fade-in")}
          />
          <div className={clsx("relative h-full w-[232px]", drawer === "closing" ? "drawer-slide-out" : "drawer-slide-in")}>
            <PortalSidebar variant="mobile" onNavigate={closeDrawer} />
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close menu"
              className="btn-secondary absolute -right-12 top-3 h-10 w-10 bg-white px-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
