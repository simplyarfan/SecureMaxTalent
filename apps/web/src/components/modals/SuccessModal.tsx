"use client";

import { useEffect } from "react";
import { clsx } from "clsx";
import { CheckCircle, X, AlertCircle, Info } from "lucide-react";

interface SuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: string;
  type?: "success" | "error" | "info";
  autoCloseDelay?: number;
}

export default function SuccessModal({
  isOpen,
  onClose,
  title,
  message,
  type = "success",
  autoCloseDelay = 3000,
}: SuccessModalProps) {
  // Auto close after delay
  useEffect(() => {
    if (isOpen && autoCloseDelay > 0) {
      const timer = setTimeout(() => {
        onClose();
      }, autoCloseDelay);
      return () => clearTimeout(timer);
    }
  }, [isOpen, autoCloseDelay, onClose]);

  if (!isOpen) return null;

  const iconConfig = {
    success: {
      Icon: CheckCircle,
      bgColor: "bg-[#ECFDF5]",
      iconColor: "text-[#059669]",
      ringColor: "ring-[#059669]/20",
    },
    error: {
      Icon: AlertCircle,
      bgColor: "bg-[#FEF2F2]",
      iconColor: "text-[#DC2626]",
      ringColor: "ring-[#DC2626]/20",
    },
    info: {
      Icon: Info,
      bgColor: "bg-[#EFF6FF]",
      iconColor: "text-[#2563EB]",
      ringColor: "ring-[#2563EB]/20",
    },
  };

  const { Icon, bgColor, iconColor, ringColor } = iconConfig[type];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1 rounded-full hover:bg-[#F3F4F6] transition-colors"
          >
            <X className="w-4 h-4 text-[#9CA3AF]" />
          </button>

          {/* Content */}
          <div className="px-6 py-8 text-center">
            {/* Icon with animation */}
            <div
              className={clsx(
                "w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center ring-8",
                bgColor,
                ringColor,
                "animate-in zoom-in-50 duration-500"
              )}
            >
              <Icon className={clsx("w-8 h-8", iconColor)} />
            </div>

            {/* Title */}
            <h3 className="text-lg font-semibold text-[#1F2937] mb-2">
              {title}
            </h3>

            {/* Message */}
            <p className="text-sm text-[#6B7280]">
              {message}
            </p>
          </div>

          {/* Progress bar for auto-close */}
          {autoCloseDelay > 0 && (
            <div className="h-1 bg-[#F3F4F6] overflow-hidden">
              <div
                className={clsx(
                  "h-full",
                  type === "success" && "bg-[#059669]",
                  type === "error" && "bg-[#DC2626]",
                  type === "info" && "bg-[#2563EB]"
                )}
                style={{
                  animation: `shrink ${autoCloseDelay}ms linear forwards`,
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Keyframe animation for progress bar */}
      <style jsx>{`
        @keyframes shrink {
          from {
            width: 100%;
          }
          to {
            width: 0%;
          }
        }
      `}</style>
    </div>
  );
}
