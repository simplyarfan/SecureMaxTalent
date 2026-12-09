"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import {
  Home,
  Briefcase,
  Users,
  Target,
  CheckSquare,
  Settings,
  BarChart3,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsUpDown,
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import type { LucideIcon } from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Only show for these roles; undefined = everyone */
  show?: (roles: { isAdmin: boolean; isHiringManager: boolean }) => boolean;
}

// Main navigation, in the order a recruiter works through the day
export const NAV_ITEMS: NavItem[] = [
  { name: "Home", href: "/dashboard", icon: Home },
  { name: "Jobs", href: "/dashboard/jobs", icon: Briefcase },
  { name: "Candidates", href: "/dashboard/candidates", icon: Users },
  { name: "Talent pools", href: "/dashboard/communities", icon: Target },
  { name: "Tasks", href: "/dashboard/tasks", icon: CheckSquare },
  {
    name: "Reports",
    href: "/dashboard/admin",
    icon: BarChart3,
    show: ({ isAdmin, isHiringManager }) => isAdmin || isHiringManager,
  },
];

/** Matches a link against the current path ("/dashboard" only matches itself). */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const COLLAPSED_KEY = "sidebar:collapsed";

/** Whether the desktop sidebar is shrunk to icons. Remembered per browser. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  return [collapsed, toggle];
}

function initials(name?: string | null): string {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

function formatRole(role?: string | null): string {
  if (!role) return "";
  return role.replace("_", " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());
}

interface SidebarProps {
  /** Rendered inside the mobile drawer instead of the floating glass panel */
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}

export function Sidebar({ variant = "desktop", onNavigate }: SidebarProps) {
  const pathname = usePathname() || "";
  const { isAdmin, isHiringManager, user, logout } = useUser();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const compact = variant === "desktop" && collapsed;
  const items = NAV_ITEMS.filter((item) => !item.show || item.show({ isAdmin, isHiringManager }));

  return (
    <nav
      aria-label="Main"
      className={clsx(
        "flex h-full flex-col text-white transition-[width] duration-200 ease-out",
        variant === "desktop"
          ? // Dark glass: translucent, blurred, with a soft top highlight
            "relative rounded-[22px] border border-white/[0.08] bg-[rgba(13,13,17,0.9)] shadow-[0_24px_60px_-24px_rgba(11,11,15,0.6),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl backdrop-saturate-150"
          : "bg-ink",
        compact ? "w-[72px] px-0 py-5" : "w-[232px] overflow-x-clip px-3 py-5"
      )}
    >
      {/* Brand */}
      <Link
        href="/dashboard"
        onClick={onNavigate}
        aria-label="SecureMax Talent home"
        className={clsx("mb-7 flex h-9 items-center", compact ? "justify-center" : "gap-2.5 px-3")}
      >
        {compact ? (
          <img src="/brand/securemax-logomark.svg" alt="SecureMax" width={34} height={35} className="h-[35px] w-[34px]" />
        ) : (
          <>
            <img src="/brand/securemax-logo-white.svg" alt="SecureMax" width={128} height={25} className="h-auto w-[128px]" />
            <span className="border-l border-white/15 pl-2.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#9a9aa3]">
              Talent
            </span>
          </>
        )}
      </Link>

      {!compact && (
        <p className="mb-1.5 px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a9aa3]">Workspace</p>
      )}

      <div className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          const name = item.href === "/dashboard/admin" && isAdmin ? "Admin" : item.name;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={compact ? name : undefined}
              aria-label={compact ? name : undefined}
              className={clsx(
                "relative flex items-center rounded-lg text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
                compact ? "mx-auto h-11 w-12 justify-center" : "h-10 gap-2.5 px-3",
                active
                  ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  : "text-[#c6c6cd] hover:bg-white/[0.05] hover:text-white"
              )}
            >
              <Icon className={compact ? "h-5 w-5" : "h-[18px] w-[18px]"} strokeWidth={1.8} aria-hidden="true" />
              {!compact && name}
              {active && (
                <span
                  aria-hidden="true"
                  className={clsx(
                    "h-1.5 w-1.5 rounded-full bg-primary",
                    compact ? "absolute right-2 top-2" : "ml-auto"
                  )}
                />
              )}
            </Link>
          );
        })}
      </div>

      {/* Collapse / expand (desktop only) */}
      {variant === "desktop" && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
          title={compact ? "Expand sidebar" : "Collapse sidebar"}
          className={clsx(
            "mt-auto mb-3 flex items-center rounded-lg text-[13px] text-[#9a9aa3] transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
            compact ? "mx-auto h-10 w-12 justify-center" : "h-9 gap-2.5 px-3"
          )}
        >
          {compact ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
              Collapse
            </>
          )}
        </button>
      )}

      {/* Signed-in user: opens the account menu */}
      <AccountMenu compact={compact} pushDown={variant !== "desktop"} onNavigate={onNavigate} />
    </nav>
  );
}

function AccountMenu({ compact, pushDown, onNavigate }: { compact: boolean; pushDown: boolean; onNavigate?: () => void }) {
  const { user, logout } = useUser();
  const [open, setOpen] = useState(false);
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

  const avatar = (
    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[#3a3a42] text-xs font-semibold text-white">
      {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(user?.fullName)}
    </span>
  );

  return (
    <div ref={ref} className={clsx("relative", pushDown && "mt-auto", !compact && "border-t border-white/10 pt-3")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        title={compact && user ? `${user.fullName}, ${formatRole(user.role)}` : undefined}
        className={clsx(
          "flex w-full items-center rounded-lg text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
          compact ? "mx-auto w-auto justify-center p-1" : "gap-2.5 px-2 py-1.5",
          open && "bg-white/[0.06]"
        )}
      >
        {avatar}
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-medium text-white">{user?.fullName ?? "Loading…"}</span>
              <span className="block truncate text-[12px] text-[#9a9aa3]">{formatRole(user?.role)}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#9a9aa3]" aria-hidden="true" />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute bottom-full z-50 mb-2 w-[220px] rounded-xl border border-line bg-white p-1 text-ink shadow-card",
            compact ? "left-0" : "left-0 right-0 w-auto"
          )}
        >
          <div className="px-3 pb-2 pt-2.5">
            <p className="truncate text-[13.5px] font-medium text-ink">{user?.fullName}</p>
            <p className="truncate text-[12.5px] text-ink-muted">{user?.email}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <Link
            role="menuitem"
            href="/dashboard/settings"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] text-ink hover:bg-surface"
          >
            <Settings className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => logout()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] text-ink hover:bg-surface"
          >
            <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
