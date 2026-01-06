"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clsx } from "clsx";
import {
  LayoutDashboard,
  Briefcase,
  Users,
  UsersRound,
  Calendar,
  Settings,
  LogOut,
  ChevronLeft,
  Shield,
} from "lucide-react";
import { useState } from "react";
import { useUser } from "@/contexts/UserContext";
import type { LucideIcon } from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Jobs", href: "/dashboard/jobs", icon: Briefcase },
  { name: "Candidates", href: "/dashboard/candidates", icon: Users },
  { name: "Communities", href: "/dashboard/communities", icon: UsersRound },
  { name: "Schedule", href: "/dashboard/schedule", icon: Calendar },
  { name: "Admin", href: "/dashboard/admin", icon: Shield, adminOnly: true },
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useUser();
  const [collapsed, setCollapsed] = useState(false);

  // Get user initials from name
  const getInitials = (name: string | undefined) => {
    if (!name) return "U";
    const parts = name.split(" ");
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <aside
      className={clsx(
        "fixed left-0 top-0 h-screen bg-white border-r border-slate-200 flex flex-col transition-all duration-200",
        collapsed ? "w-16" : "w-52"
      )}
    >
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200">
        {!collapsed && (
          <Link href="/dashboard" className="flex items-center">
            <img src="/SM_Logo.png" alt="SecureMax" className="h-8 w-auto" />
          </Link>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
        >
          <ChevronLeft
            className={clsx("w-5 h-5 transition-transform", collapsed && "rotate-180")}
          />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-2 space-y-1">
        {navigation
          .filter((item) => !item.adminOnly || user?.role === "ADMIN")
          .map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={clsx(
                  "flex items-center gap-3 h-10 px-3 rounded transition-colors",
                  isActive
                    ? "bg-deep-indigo/10 text-deep-indigo"
                    : "text-slate-500 hover:bg-slate-50 hover:text-charcoal"
                )}
              >
                <item.icon className="w-5 h-5 flex-shrink-0" />
                {!collapsed && (
                  <span className="text-small font-semibold">{item.name}</span>
                )}
              </Link>
            );
          })}
      </nav>

      {/* User Section */}
      <div className="p-3 border-t border-slate-200">
        <div
          className={clsx(
            "flex items-center gap-3",
            collapsed && "justify-center"
          )}
        >
          <div className="w-8 h-8 rounded-full bg-deep-indigo text-white flex items-center justify-center text-small font-semibold">
            {getInitials(user?.fullName)}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-small font-semibold text-charcoal truncate">
                {user?.fullName || "Loading..."}
              </p>
              <p className="text-tiny text-slate-500">{user?.role || ""}</p>
            </div>
          )}
        </div>
        {!collapsed && (
          <button
            onClick={handleLogout}
            className="mt-3 flex items-center gap-2 text-small text-slate-500 hover:text-charcoal w-full px-2 py-1.5 rounded hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        )}
      </div>
    </aside>
  );
}
