"use client";

import { Search, Bell, HelpCircle } from "lucide-react";
import { useState } from "react";

export function TopBar() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8">
      {/* Search */}
      <div className="relative w-80">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search candidates, jobs..."
          className="w-full h-10 pl-10 pr-4 rounded border border-slate-200 text-small focus:border-accent-blue focus:ring-2 focus:ring-accent-blue/10 outline-none transition-all"
        />
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        <button className="relative p-2 rounded hover:bg-slate-100 text-slate-500 hover:text-charcoal transition-colors">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-error-red rounded-full" />
        </button>
        <button className="p-2 rounded hover:bg-slate-100 text-slate-500 hover:text-charcoal transition-colors">
          <HelpCircle className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
