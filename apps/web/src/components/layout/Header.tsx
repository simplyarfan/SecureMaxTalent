"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus, Search, Menu, X, Briefcase, UserPlus, CheckSquare } from "lucide-react";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { Sidebar } from "./Sidebar";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { useUser } from "@/contexts/UserContext";

/**
 * Top bar: global candidate search, notifications and the Create menu.
 * The navigation itself lives in the dark Sidebar.
 */
export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { isHiringManager } = useUser();
  const [query, setQuery] = useState("");
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const createRef = useRef<HTMLDivElement>(null);

  // Close menus on route change and on outside click
  useEffect(() => {
    setIsMobileNavOpen(false);
    setIsCreateOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (createRef.current && !createRef.current.contains(event.target as Node)) {
        setIsCreateOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/dashboard/candidates?q=${encodeURIComponent(q)}` : "/dashboard/candidates");
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-md lg:px-8">
      {/* Mobile menu toggle */}
      <button
        type="button"
        onClick={() => setIsMobileNavOpen(true)}
        className="grid h-10 w-10 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink lg:hidden"
        aria-label="Open menu"
        aria-expanded={isMobileNavOpen}
        aria-controls="mobile-nav"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Global search: candidates by name, email or skill */}
      <form onSubmit={submitSearch} role="search" className="relative w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search candidates"
          aria-label="Search candidates"
          className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-soft focus:border-ink/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-ink/10"
        />
      </form>

      <div className="ml-auto flex items-center gap-2">
        <NotificationsDropdown />

        {/* Create menu */}
        <div className="relative" ref={createRef}>
          <button
            type="button"
            onClick={() => setIsCreateOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={isCreateOpen}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[14px] font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} />
            <span className="hidden sm:inline">Create</span>
          </button>
          {isCreateOpen && (
            <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-line bg-white p-1.5 shadow-card">
              {!isHiringManager && (
                <Link
                  role="menuitem"
                  href="/dashboard/jobs/new"
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] text-ink hover:bg-surface"
                >
                  <Briefcase className="h-4 w-4 text-ink-muted" /> New job
                </Link>
              )}
              {!isHiringManager && (
                <Link
                  role="menuitem"
                  href="/dashboard/candidates?addCandidate=true"
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] text-ink hover:bg-surface"
                >
                  <UserPlus className="h-4 w-4 text-ink-muted" /> Add candidate
                </Link>
              )}
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setIsCreateOpen(false);
                  setIsTaskModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-ink hover:bg-surface"
              >
                <CheckSquare className="h-4 w-4 text-ink-muted" /> New task
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer with the same sidebar */}
      {isMobileNavOpen && (
        <div id="mobile-nav" className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setIsMobileNavOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div className="relative h-full w-[232px]">
            <Sidebar variant="mobile" onNavigate={() => setIsMobileNavOpen(false)} />
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(false)}
              aria-label="Close menu"
              className="absolute -right-12 top-3 grid h-10 w-10 place-items-center rounded-lg bg-white text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <TaskCreateModal isOpen={isTaskModalOpen} onClose={() => setIsTaskModalOpen(false)} />
    </header>
  );
}
