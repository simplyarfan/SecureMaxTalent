import { HTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "active" | "draft" | "paused" | "archived" | "new";
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "active", children, ...props }, ref) => {
    const variants = {
      active: "bg-[#10B981]/10 text-[#10B981]",
      draft: "bg-[#F59E0B]/10 text-[#D97706]",
      paused: "bg-[#64748B]/10 text-[#64748B]",
      archived: "bg-[#94A3B8]/10 text-[#94A3B8]",
      new: "bg-[#3B82F6]/10 text-[#3B82F6]",
    };

    return (
      <span
        ref={ref}
        className={clsx(
          "inline-flex items-center px-3 py-1.5 rounded-full",
          "text-xs font-semibold",
          variants[variant],
          className
        )}
        {...props}
      >
        {children}
      </span>
    );
  }
);

Badge.displayName = "Badge";
