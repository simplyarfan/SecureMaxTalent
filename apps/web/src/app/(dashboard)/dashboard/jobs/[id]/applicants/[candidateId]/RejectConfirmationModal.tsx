"use client";

import { useState } from "react";
import { X, XCircle, Loader2 } from "lucide-react";
import { clsx } from "clsx";

const REJECTION_REASONS = [
  "Not enough experience for the role",
  "Skills don't match the requirements",
  "Cultural fit concerns",
  "Salary expectations too high",
  "Failed technical assessment",
  "Better qualified candidates available",
  "Position filled by another candidate",
  "Unresponsive during the process",
  "Other",
];

export default function RejectConfirmationModal({
  candidateName,
  onConfirm,
  onClose,
  isLoading,
}: {
  candidateName: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
  isLoading: boolean;
}) {
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [otherReason, setOtherReason] = useState<string>("");

  const isOtherSelected = selectedReason === "Other";
  const finalReason = isOtherSelected ? otherReason.trim() : selectedReason;
  const canSubmit = selectedReason && (!isOtherSelected || otherReason.trim().length > 0);

  const handleConfirm = () => {
    if (canSubmit) {
      onConfirm(finalReason);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition-colors z-10"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pt-8 pb-6 px-6">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-8 h-8 text-red-500" />
          </div>

          <h2 className="text-xl font-semibold text-gray-900 mb-2 text-center">
            Reject Candidate?
          </h2>

          <p className="text-gray-500 text-sm mb-5 text-center">
            You&apos;re about to reject <span className="font-medium text-gray-700">{candidateName}</span> from this position.
          </p>

          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Reason for rejection <span className="text-red-500">*</span>
            </label>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {REJECTION_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={clsx(
                    "flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors",
                    selectedReason === reason
                      ? "border-red-500 bg-red-50"
                      : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                  )}
                >
                  <input
                    type="radio"
                    name="rejectionReason"
                    value={reason}
                    checked={selectedReason === reason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="w-4 h-4 text-red-500 focus:ring-red-500 border-gray-300"
                  />
                  <span className="text-sm text-gray-700">{reason}</span>
                </label>
              ))}
            </div>

            {isOtherSelected && (
              <div className="mt-3">
                <textarea
                  value={otherReason}
                  onChange={(e) => setOtherReason(e.target.value)}
                  placeholder="Please specify the reason for rejection..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:border-red-500 focus:ring-1 focus:ring-red-500 resize-none"
                  rows={3}
                  autoFocus
                />
                {otherReason.trim().length === 0 && (
                  <p className="text-xs text-red-500 mt-1">Please provide a reason</p>
                )}
              </div>
            )}
          </div>

          <div className="bg-gray-50 rounded-xl p-4 text-left mb-6">
            <p className="text-xs text-gray-500 leading-relaxed">
              This will permanently mark the candidate as rejected. You won&apos;t be able to schedule interviews, upload attachments, or change their status afterward.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              disabled={isLoading}
              className="flex-1 px-4 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={isLoading || !canSubmit}
              className="flex-1 px-4 py-2.5 text-sm font-medium bg-red-500 text-white rounded-xl hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Rejecting...
                </>
              ) : (
                "Reject"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
