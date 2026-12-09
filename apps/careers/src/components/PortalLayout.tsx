"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { LogOut, Settings, User, LayoutDashboard, Briefcase } from "lucide-react";
import { clsx } from "clsx";
import { NotificationsBell } from "./NotificationsBell";

interface PortalLayoutProps {
  children: React.ReactNode;
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutRef = useRef<HTMLDivElement>(null);

  // Close popup when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (logoutRef.current && !logoutRef.current.contains(event.target as Node)) {
        setShowLogoutConfirm(false);
      }
    };
    if (showLogoutConfirm) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showLogoutConfirm]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
    router.refresh();
  };

  const navItems = [
    { href: "/portal", label: "Dashboard", icon: LayoutDashboard },
    { href: "/portal/my-profile", label: "My profile", icon: User },
    { href: "/portal/jobs", label: "Browse jobs", icon: Briefcase },
  ];

  const isActive = (href: string) => {
    if (href === "/portal") {
      return pathname === "/portal";
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen bg-surface/60 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-line bg-white/90 backdrop-blur-md backdrop-saturate-150">
        <div className="mx-auto max-w-content px-5 sm:px-8 lg:px-12">
          <div className="flex h-[72px] items-center justify-between">
            {/* Logo */}
            <Link href="/portal" className="flex items-center gap-3" aria-label="Candidate portal home">
              <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[140px] sm:w-[170px]" />
              <span className="hidden border-l border-line pl-3 font-mono text-eyebrow text-ink-muted lg:inline">Candidate portal</span>
            </Link>

            {/* Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      "flex h-10 items-center gap-2 rounded-lg px-3.5 text-[14.5px] font-medium transition-colors",
                      active
                        ? "bg-surface text-ink"
                        : "text-ink-muted hover:bg-surface hover:text-ink"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* User Menu */}
            <div className="flex items-center gap-1">
              <NotificationsBell />
              <Link
                href="/portal/profile"
                className={clsx(
                  "grid h-10 w-10 place-items-center rounded-lg transition-colors",
                  pathname === "/portal/profile"
                    ? "bg-surface text-ink"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                )}
                title="Settings"
                aria-label="Account settings"
              >
                <Settings className="w-5 h-5" />
              </Link>
              <div ref={logoutRef} className="relative">
                <button
                  onClick={() => setShowLogoutConfirm(!showLogoutConfirm)}
                  className={clsx(
                    "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                    showLogoutConfirm
                      ? "text-red-600 bg-red-50"
                      : "text-slate-600 hover:text-red-600 hover:bg-red-50"
                  )}
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>

                {/* Logout Confirmation Popup */}
                <div
                  className={clsx(
                    "absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-lg border border-slate-200 p-4 z-50 transition-all duration-200 origin-top-right",
                    showLogoutConfirm
                      ? "opacity-100 scale-100 translate-y-0"
                      : "opacity-0 scale-95 -translate-y-2 pointer-events-none"
                  )}
                >
                  <p className="text-sm text-slate-700 mb-3">Sign out of your candidate account?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowLogoutConfirm(false)}
                      className="flex-1 px-3 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex-1 px-3 py-2 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      {isLoggingOut ? (
                        <>
                          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          <span>Logging out...</span>
                        </>
                      ) : (
                        "Sign out"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className="md:hidden border-t border-slate-100">
          <div className="flex items-center justify-around py-2 px-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "flex flex-col items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg transition-colors",
                    active
                      ? "text-ink"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  <Icon className="w-5 h-5" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-line bg-white">
        <div className="mx-auto flex max-w-content flex-col items-center justify-between gap-4 px-5 py-6 text-[13px] text-ink-muted sm:flex-row sm:px-8 lg:px-12">
          <div className="flex items-center gap-3">
            <img src="/brand/securemax-logomark.svg" alt="" width={20} height={20} className="h-5 w-5" />
            <span>&copy; {new Date().getFullYear()} SecureMax. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/" className="transition-colors hover:text-ink">Open roles</Link>
            <Link href="/legal/privacy" className="transition-colors hover:text-ink">Privacy policy</Link>
            <Link href="/legal/terms" className="transition-colors hover:text-ink">Terms of use</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
