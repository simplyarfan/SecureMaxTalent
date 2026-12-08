"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import {
  Plus,
  ChevronDown,
  LogOut,
  Settings,
  Menu,
  X,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { useUser } from "@/contexts/UserContext";

// Navigation items with role restrictions
const mainNavigation = [
  { name: "Home", href: "/dashboard" },
  { name: "Jobs", href: "/dashboard/jobs" },
  { name: "Candidates", href: "/dashboard/candidates" },
  { name: "Communities", href: "/dashboard/communities" },
  { name: "Admin", href: "/dashboard/admin", adminOnly: true },
  { name: "Metrics", href: "/dashboard/admin", hiringManagerOnly: true },
];

export function Header() {
  const pathname = usePathname();
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const { isHiringManager, isAdmin, user, logout } = useUser();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setIsUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close the mobile menu whenever the route changes
  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "HIRING_MANAGER":
        return "bg-purple-100 text-purple-700";
      case "RECRUITER":
        return "bg-blue-100 text-blue-700";
      case "ADMIN":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const formatRole = (role: string) => {
    return role.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  // Filter navigation items based on user role
  const filteredNavigation = mainNavigation.filter((item) => {
    // Admin-only items (like Admin page)
    if ("adminOnly" in item && item.adminOnly) {
      return isAdmin;
    }
    // Hiring Manager only items (Metrics link - shows for hiring managers, not admins who have "Admin")
    if ("hiringManagerOnly" in item && item.hiringManagerOnly) {
      return isHiringManager && !isAdmin;
    }
    return true;
  });

  const isActiveLink = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard";
    }
    return pathname.startsWith(href);
  };

  const handleLogout = async () => {
    setIsUserDropdownOpen(false);
    await logout();
  };

  return (
    <header className="sticky top-0 z-50 flex h-16 items-center border-b border-line bg-white/90 px-3 backdrop-blur-md backdrop-saturate-150 sm:px-4 lg:px-6">
      {/* Mobile menu toggle */}
      <button
        type="button"
        onClick={() => setIsMobileNavOpen((open) => !open)}
        className="mr-1 grid h-10 w-10 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink md:hidden"
        aria-label={isMobileNavOpen ? "Close menu" : "Open menu"}
        aria-expanded={isMobileNavOpen}
        aria-controls="mobile-nav"
      >
        {isMobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {/* Logo */}
      <Link href="/dashboard" className="mr-4 flex shrink-0 items-center gap-3 md:mr-8" aria-label="SecureMax Talent home">
        <img src="/brand/securemax-logo.svg" alt="SecureMax" width={150} height={29} className="h-auto w-[112px] sm:w-[140px]" />
        <span className="hidden border-l border-line pl-3 font-mono text-eyebrow text-ink-muted xl:inline">Talent</span>
      </Link>

      {/* Main Navigation */}
      <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
        {filteredNavigation.map((item) => {
          const isActive = isActiveLink(item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              className={clsx(
                "relative flex h-9 items-center gap-1 rounded-lg px-3 text-[14.5px] font-medium transition-colors",
                isActive
                  ? "bg-surface text-ink"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              )}
            >
              {item.name}
            </Link>
          );
        })}
      </nav>

      {/* Right Section */}
      <div className="ml-auto flex items-center gap-1 sm:gap-3">
        <NotificationsDropdown />

        <button
          onClick={() => setIsTaskModalOpen(true)}
          className="grid h-10 w-10 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          title="Create task"
          aria-label="Create task"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* User Avatar with Dropdown */}
        <div className="relative" ref={userDropdownRef}>
          <button
            onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-ink text-white flex items-center justify-center text-xs font-semibold overflow-hidden">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    e.currentTarget.parentElement!.textContent = user.fullName
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase();
                  }}
                />
              ) : (
                user?.fullName
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase() || "?"
              )}
            </div>
            <div className="hidden sm:flex flex-col items-start">
              <span className="text-xs font-medium text-gray-800 max-w-[100px] truncate">
                {user?.fullName}
              </span>
              <span
                className={clsx(
                  "text-[10px] px-1.5 py-0.5 rounded-full font-medium",
                  user?.role ? getRoleBadgeColor(user.role) : "bg-gray-100 text-gray-700"
                )}
              >
                {user?.role ? formatRole(user.role) : "Loading..."}
              </span>
            </div>
            <ChevronDown
              className={clsx(
                "w-4 h-4 text-gray-500 transition-transform",
                isUserDropdownOpen && "rotate-180"
              )}
            />
          </button>

          {/* Simplified User Menu Dropdown */}
          {isUserDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
              <Link
                href="/dashboard/settings"
                onClick={() => setIsUserDropdownOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-800 hover:bg-gray-100 transition-colors"
              >
                <Settings className="w-4 h-4 text-gray-500" />
                <span>Settings</span>
              </Link>
              <div className="border-t border-gray-200 my-1" />
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 px-4 py-2.5 w-full text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile navigation panel */}
      {isMobileNavOpen && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="absolute inset-x-0 top-full border-b border-line bg-white px-3 py-2 shadow-lg md:hidden"
        >
          {filteredNavigation.map((item) => {
            const isActive = isActiveLink(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={clsx(
                  "flex h-11 items-center rounded-lg px-3 text-[15px] font-medium transition-colors",
                  isActive ? "bg-surface text-ink" : "text-ink-muted hover:bg-surface hover:text-ink"
                )}
              >
                {item.name}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Task Create Modal */}
      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
      />
    </header>
  );
}
