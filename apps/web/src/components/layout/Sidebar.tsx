"use client";

import Link from "next/link";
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
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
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

/** The pipeline board needs the width, so the sidebar shrinks to icons there. */
export function isCompactRoute(pathname: string): boolean {
  return /^\/dashboard\/jobs\/[^/]+$/.test(pathname) && !/\/(new|drafts|approvals)$/.test(pathname);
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
  /** Rendered inside the mobile drawer instead of the fixed rail */
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}

export function Sidebar({ variant = "desktop", onNavigate }: SidebarProps) {
  const pathname = usePathname() || "";
  const { isAdmin, isHiringManager, user, logout } = useUser();
  const compact = variant === "desktop" && isCompactRoute(pathname);
  const items = NAV_ITEMS.filter((item) => !item.show || item.show({ isAdmin, isHiringManager }));

  return (
    <nav
      aria-label="Main"
      className={clsx(
        "flex h-full flex-col bg-ink text-white",
        compact ? "w-[76px] px-0 py-5" : "w-[232px] px-3 py-5"
      )}
    >
      {/* Brand */}
      <Link
        href="/dashboard"
        onClick={onNavigate}
        aria-label="SecureMax Talent home"
        className={clsx("mb-7 flex items-center", compact ? "justify-center" : "gap-2.5 px-3")}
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
                active ? "bg-[#1f1f24] text-white" : "text-[#c6c6cd] hover:bg-white/5 hover:text-white"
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

      {/* Signed-in user */}
      <div className={clsx("mt-auto", compact ? "flex justify-center" : "border-t border-white/10 pt-3")}>
        {compact ? (
          <div
            title={user ? `${user.fullName}, ${formatRole(user.role)}` : undefined}
            className="grid h-9 w-9 place-items-center rounded-full bg-[#3a3a42] text-xs font-semibold"
          >
            {initials(user?.fullName)}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 px-2">
            <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[#3a3a42] text-xs font-semibold">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                initials(user?.fullName)
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-white">{user?.fullName ?? "Loading…"}</p>
              <p className="truncate text-[12px] text-[#9a9aa3]">{formatRole(user?.role)}</p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              title="Sign out"
              aria-label="Sign out"
              className="grid h-8 w-8 place-items-center rounded-md text-[#9a9aa3] transition-colors hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
