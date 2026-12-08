"use client";

import { useState } from "react";
import { X, Mail, Loader2, RotateCcw } from "lucide-react";
import type { Interview } from "./types";

export default function RescheduleInterviewModal({
  interview,
  candidateName,
  jobTitle,
  onClose,
  onSuccess,
  isRescheduling,
  setIsRescheduling,
}: {
  interview: Interview;
  candidateName: string;
  jobTitle: string;
  onClose: () => void;
  onSuccess: () => void;
  isRescheduling: boolean;
  setIsRescheduling: (value: boolean) => void;
}) {
  const currentDate = new Date(interview.scheduledAt);
  // Date and time inputs work in the browser's local time, so build both from local parts
  const pad = (n: number) => String(n).padStart(2, "0");
  const [scheduledDate, setScheduledDate] = useState(
    `${currentDate.getFullYear()}-${pad(currentDate.getMonth() + 1)}-${pad(currentDate.getDate())}`
  );
  const [scheduledTime, setScheduledTime] = useState(
    `${pad(currentDate.getHours())}:${pad(currentDate.getMinutes())}`
  );
  const [durationMinutes, setDurationMinutes] = useState(interview.durationMinutes);
  const [location, setLocation] = useState(interview.location || "");
  const [reason, setReason] = useState("");
  const [ccEmails, setCcEmails] = useState("");
  const [bccEmails, setBccEmails] = useState("");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parseEmails = (emailString: string): string[] => {
    return emailString
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  };

  const durationOptions = [
    { value: 30, label: "30 minutes" },
    { value: 45, label: "45 minutes" },
    { value: 60, label: "1 hour" },
    { value: 90, label: "1.5 hours" },
    { value: 120, label: "2 hours" },
  ];

  const handleReschedule = async () => {
    if (!scheduledDate || !scheduledTime) {
      setError("Please select date and time");
      return;
    }

    const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}`);
    if (scheduledAt <= new Date()) {
      setError("Interview time must be in the future");
      return;
    }

    setIsRescheduling(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/interviews/${interview.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduledAt: scheduledAt.toISOString(),
            durationMinutes,
            location: location.trim() || undefined,
            reason: reason.trim() || undefined,
            sendNotification: true,
            ccEmails: parseEmails(ccEmails),
            bccEmails: parseEmails(bccEmails),
          }),
        }
      );

      const data = await res.json();

      if (res.ok && data.success) {
        onSuccess();
      } else {
        setError(data.error || "Failed to reschedule interview");
      }
    } catch (err) {
      console.error("Reschedule interview failed:", err);
      setError("An error occurred. Please try again.");
    } finally {
      setIsRescheduling(false);
    }
  };

  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const interviewTypeLabels: Record<string, string> = {
    VIDEO: "Video Call",
    IN_PERSON: "In-Person",
    PHONE: "Phone Call",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-lg shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Reschedule Interview
            </h2>
            <p className="text-sm text-gray-500">
              {candidateName} - {jobTitle}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              {interviewTypeLabels[interview.type] || interview.type} •{" "}
              Currently: {currentDate.toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              })} at {currentDate.toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              })}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              New Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              min={today}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              New Time <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                "09:00", "09:30", "10:00", "10:30",
                "11:00", "11:30", "12:00", "12:30",
                "13:00", "13:30", "14:00", "14:30",
                "15:00", "15:30", "16:00", "16:30",
                "17:00", "17:30", "18:00", "18:30",
              ].map((time) => (
                <button
                  key={time}
                  type="button"
                  onClick={() => setScheduledTime(time)}
                  className={`py-2 px-2 text-sm rounded-lg border transition-colors ${
                    scheduledTime === time
                      ? "border-blue-500 bg-blue-50 text-blue-700 font-medium"
                      : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {new Date(`2000-01-01T${time}`).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Need a different time?{" "}
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="inline-block w-24 px-2 py-1 ml-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Duration
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {durationOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {interview.type === "IN_PERSON" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Office address or meeting room..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reason for Rescheduling
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional: Let the candidate know why you're rescheduling..."
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            />
          </div>

          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700 flex items-center gap-2">
            <Mail className="h-4 w-4 flex-shrink-0" />
            <span>A notification email will be sent to the candidate with the updated schedule.</span>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowCcBcc(!showCcBcc)}
              className="text-sm text-primary-700 hover:text-primary-800 flex items-center gap-1"
            >
              {showCcBcc ? "Hide" : "Add"} CC/BCC
            </button>

            {showCcBcc && (
              <div className="space-y-3 p-3 bg-gray-50 rounded-lg">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    CC (separate multiple emails with commas)
                  </label>
                  <input
                    type="text"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                    placeholder="manager@company.com, hr@company.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    BCC (separate multiple emails with commas)
                  </label>
                  <input
                    type="text"
                    value={bccEmails}
                    onChange={(e) => setBccEmails(e.target.value)}
                    placeholder="records@company.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {interview.type === "VIDEO" && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700">
              The existing Microsoft Teams meeting will be updated with the new time.
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50 rounded-b-lg flex-shrink-0">
          <button
            onClick={onClose}
            disabled={isRescheduling}
            className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleReschedule}
            disabled={!scheduledDate || !scheduledTime || isRescheduling}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isRescheduling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Rescheduling...
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" />
                Reschedule Interview
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
