"use client";

import { useState, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { clsx } from "clsx";

interface CollapsibleSectionProps {
  title: string;
  icon?: ReactNode;
  badge?: string;
  defaultOpen?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  icon,
  badge,
  defaultOpen = false,
  actions,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className="w-full flex items-center gap-2 px-4 py-3 bg-[#F9FAFB] hover:bg-[#F3F4F6] transition-colors text-left cursor-pointer select-none"
      >
        {icon && <span className="text-[#6B7280] flex-shrink-0">{icon}</span>}
        <span className="text-sm font-semibold text-[#374151] flex-1">{title}</span>
        {badge && (
          <span className="text-xs text-[#6B7280] bg-[#E5E7EB] px-2 py-0.5 rounded-full">
            {badge}
          </span>
        )}
        {actions && (
          <span
            onClick={(e) => e.stopPropagation()}
            className="flex-shrink-0"
          >
            {actions}
          </span>
        )}
        <ChevronDown
          className={clsx(
            "w-4 h-4 text-[#9CA3AF] transition-transform duration-200 flex-shrink-0",
            isOpen && "rotate-180"
          )}
        />
      </div>
      <div
        className={clsx(
          "grid transition-[grid-template-rows] duration-200 ease-in-out",
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden">
          <div className="p-4">{children}</div>
        </div>
      </div>
    </div>
  );
}
