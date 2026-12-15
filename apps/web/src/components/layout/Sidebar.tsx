"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  ClipboardCheck,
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
  {
    name: "Approvals",
    href: "/dashboard/jobs/approvals",
    icon: ClipboardCheck,
    show: ({ isAdmin, isHiringManager }) => isAdmin || isHiringManager,
  },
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
/** Pages with their own nav item, so their parent item doesn't light up too */
const OWN_NAV_PATHS = ["/dashboard/jobs/approvals"];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  const ownPath = OWN_NAV_PATHS.find((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (ownPath && ownPath !== href) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const COLLAPSED_KEY = "sidebar:collapsed";
/** Space between the collapsed sidebar and its account menu */
const MENU_GAP_PX = 12;

/** Whether the desktop sidebar is shrunk to icons. Remembered per browser.
 *  `ready` turns true one frame after the saved choice is applied, so the page
 *  doesn't play the collapse animation on load. */
export function useSidebarCollapsed(): [boolean, () => void, boolean] {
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

// One easing for the whole sidebar: quick start, long soft landing (the iOS sheet curve)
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
  const [collapsed, toggleCollapsed, ready] = useSidebarCollapsed();
  const compact = variant === "desktop" && collapsed;
  const items = NAV_ITEMS.filter((item) => !item.show || item.show({ isAdmin, isHiringManager }));

  return (
    <nav
      aria-label="Main"
      className={clsx(
        // Icons keep the same x position in both widths; only the width and the labels animate
        "flex h-full flex-col overflow-x-clip px-3 py-5 text-white",
        ready && clsx("transition-[width] duration-300 motion-reduce:transition-none", SIDEBAR_EASE),
        variant === "desktop"
          ? // Dark glass: translucent, blurred, with a soft top highlight
            "relative rounded-[22px] border border-white/[0.08] bg-[rgba(13,13,17,0.9)] shadow-[0_24px_60px_-24px_rgba(11,11,15,0.6),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl backdrop-saturate-150"
          : "bg-ink",
        compact ? "w-[72px]" : "w-[232px]"
      )}
    >
      {/* Brand: the mark never moves or resizes; only the "SecureMax" wordmark fades beside it */}
      <Link
        href="/dashboard"
        onClick={onNavigate}
        aria-label="SecureMax Talent home"
        className="mb-6 flex h-10 items-center gap-1 px-2"
      >
        <img src="/brand/securemax-logomark.svg" alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
        {/* The full logo, shifted left so only its wordmark shows */}
        <span aria-hidden="true" className={clsx("block w-[139px] shrink-0 overflow-hidden", fadeLabel(compact))}>
          <img src="/brand/securemax-logo-white.svg" alt="" width={171} height={33} className="-ml-8 h-auto w-[171px] max-w-none" />
        </span>
      </Link>

      <p
        aria-hidden={compact}
        className={clsx("mb-1.5 px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a9aa3]", fadeLabel(compact))}
      >
        Workspace
      </p>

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
                "h-10 gap-3 px-[15px]",
                active
                  ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  : "text-[#c6c6cd] hover:bg-white/[0.05] hover:text-white"
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className={fadeLabel(compact)}>{name}</span>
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

      {/* Collapse / expand (desktop only) */}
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

      {/* Signed-in user: opens the account menu */}
      <AccountMenu compact={compact} pushDown={variant !== "desktop"} onNavigate={onNavigate} />
    </nav>
  );
}

function AccountMenu({ compact, pushDown, onNavigate }: { compact: boolean; pushDown: boolean; onNavigate?: () => void }) {
  const { user, logout } = useUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // In the collapsed rail the menu would be cut off by the sidebar, so it opens beside it instead
  const [beside, setBeside] = useState<{ left: number; bottom: number } | null>(null);

  useEffect(() => {
    if (!open || !compact || !ref.current) {
      setBeside(null);
      return;
    }
    const place = () => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      // Sit beside the sidebar panel itself, not just the avatar button
      const panel = ref.current?.closest("aside")?.getBoundingClientRect();
      const edge = Math.max(rect.right, panel?.right ?? 0);
      setBeside({ left: edge + MENU_GAP_PX, bottom: window.innerHeight - rect.bottom });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, compact]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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

  const menu = (
        <div
          ref={menuRef}
          role="menu"
          style={beside ? { left: beside.left, bottom: beside.bottom } : undefined}
          className={clsx(
            "z-50 w-[220px] rounded-xl border border-white/10 bg-[#1c1c21]/95 p-1 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl",
            beside ? "fixed" : "absolute bottom-full left-0 right-0 mb-2 w-auto"
          )}
        >
          <div className="px-3 pb-2 pt-2.5">
            <p className="truncate text-[13.5px] font-medium text-white">{user?.fullName}</p>
            <p className="truncate text-[12.5px] text-[#9a9aa3]">{user?.email}</p>
          </div>
          <div className="my-1 border-t border-white/10" />
          <Link
            role="menuitem"
            href="/dashboard/settings"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] text-white/90 hover:bg-white/[0.08] hover:text-white"
          >
            <Settings className="h-4 w-4 text-[#9a9aa3]" aria-hidden="true" /> Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => logout()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] text-white/90 hover:bg-white/[0.08] hover:text-white"
          >
            <LogOut className="h-4 w-4 text-[#9a9aa3]" aria-hidden="true" /> Log out
          </button>
        </div>
  );

  return (
    <div ref={ref} className={clsx("relative border-t border-white/10 pt-3", pushDown && "mt-auto")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        title={compact && user ? `${user.fullName}, ${formatRole(user.role)}` : undefined}
        className={clsx(
          "flex w-full items-center rounded-lg text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40",
          "gap-2.5 px-[6px] py-1.5",
          open && "bg-white/[0.06]"
        )}
      >
        {avatar}
        <span className={clsx("flex min-w-0 flex-1 items-center gap-2.5", fadeLabel(compact))}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-medium text-white">{user?.fullName ?? "Loading…"}</span>
              <span className="block truncate text-[12px] text-[#9a9aa3]">{formatRole(user?.role)}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#9a9aa3]" aria-hidden="true" />
        </span>
      </button>

      {open && !compact && menu}
      {open && compact && beside && createPortal(menu, document.body)}
    </div>
  );
}
