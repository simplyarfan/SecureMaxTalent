"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import {
  Plus,
  ChevronDown,
  LogOut,
  Settings,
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
    <header className="h-14 bg-white border-b border-[#E5E7EB] flex items-center px-4 sticky top-0 z-50">
      {/* Logo */}
      <Link href="/dashboard" className="flex items-center mr-8">
        <img src="/SM_Logo.png" alt="SecureMax" className="h-8 w-auto" />
      </Link>

      {/* Main Navigation */}
      <nav className="flex items-center gap-1 h-full">
        {filteredNavigation.map((item) => {
          const isActive = isActiveLink(item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              className={clsx(
                "flex items-center gap-1 px-3 h-full text-sm font-medium transition-colors relative",
                isActive
                  ? "text-[#1F2937]"
                  : "text-[#6B7280] hover:text-[#1F2937]"
              )}
            >
              {item.name}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Right Section */}
      <div className="flex items-center gap-3 ml-auto">
        <NotificationsDropdown />

        <button
          onClick={() => setIsTaskModalOpen(true)}
          className="p-2 rounded hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#1F2937] transition-colors"
          title="Create Task"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* User Avatar with Dropdown */}
        <div className="relative" ref={userDropdownRef}>
          <button
            onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[#F3F4F6] transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-primary-hover text-white flex items-center justify-center text-xs font-semibold overflow-hidden">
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
              <span className="text-xs font-medium text-[#1F2937] max-w-[100px] truncate">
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
                "w-4 h-4 text-[#6B7280] transition-transform",
                isUserDropdownOpen && "rotate-180"
              )}
            />
          </button>

          {/* Simplified User Menu Dropdown */}
          {isUserDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-lg shadow-lg border border-[#E5E7EB] py-1 z-50">
              <Link
                href="/dashboard/settings"
                onClick={() => setIsUserDropdownOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#1F2937] hover:bg-[#F3F4F6] transition-colors"
              >
                <Settings className="w-4 h-4 text-[#6B7280]" />
                <span>Settings</span>
              </Link>
              <div className="border-t border-[#E5E7EB] my-1" />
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

      {/* Task Create Modal */}
      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
      />
    </header>
  );
}
