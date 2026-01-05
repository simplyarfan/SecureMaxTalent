import { InputHTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, id, ...props }, ref) => {
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={id}
            className="block text-sm font-semibold text-[#0F172A] mb-2"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          className={clsx(
            "h-12 px-4 w-full border rounded text-base text-[#0F172A] bg-white transition-all duration-150",
            "placeholder:text-[#94A3B8]",
            "focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/10",
            error
              ? "border-[#EF4444] focus:border-[#EF4444]"
              : "border-[#E2E8F0] focus:border-[#3B82F6]",
            className
          )}
          {...props}
        />
        {error && (
          <p className="mt-1 text-sm text-[#EF4444]">{error}</p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
