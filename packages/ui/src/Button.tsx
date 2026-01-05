import { ButtonHTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", isLoading, children, disabled, ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center justify-center font-semibold transition-all duration-150 ease-out rounded disabled:cursor-not-allowed";

    const variants = {
      primary:
        "bg-[#3B82F6] text-white hover:bg-[#2563EB] active:bg-[#1D4ED8] active:scale-[0.98] disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]",
      secondary:
        "bg-transparent text-[#0F172A] border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] active:bg-[#F1F5F9]",
      ghost:
        "bg-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] active:bg-[#F1F5F9]",
      danger:
        "bg-[#EF4444] text-white hover:bg-[#DC2626] active:bg-[#B91C1C]",
    };

    const sizes = {
      sm: "h-8 px-3 text-sm",
      md: "h-12 px-6 text-base",
      lg: "h-14 px-8 text-lg",
    };

    return (
      <button
        ref={ref}
        className={clsx(baseStyles, variants[variant], sizes[size], className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
