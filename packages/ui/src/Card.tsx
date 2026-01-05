import { HTMLAttributes, forwardRef } from "react";
import { clsx } from "clsx";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, interactive, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={clsx(
          "bg-white border border-[#E2E8F0] rounded-lg p-8",
          "shadow-[0_1px_3px_rgba(0,0,0,0.08)]",
          interactive && [
            "transition-all duration-150 cursor-pointer",
            "hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)]",
            "hover:-translate-y-0.5",
          ],
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = "Card";
