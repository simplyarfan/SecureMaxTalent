"use client";

import { useState, useRef } from "react";
import {
  X,
  Phone,
  Video,
  User,
  Calendar,
  Upload,
  Paperclip,
  Trash2,
  Loader2,
} from "lucide-react";

export default function ScheduleInterviewModal({
  applicationId,
  candidateName,
  jobTitle,
  onClose,
  onSuccess,
  isScheduling,
  setIsScheduling,
}: {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  onClose: () => void;
  onSuccess: () => void;
  isScheduling: boolean;
  setIsScheduling: (value: boolean) => void;
}) {
  const [interviewType, setInterviewType] = useState("VIDEO");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [notes, setNotes] = useState("");
  const sendInvite = true;
  const [ccEmails, setCcEmails] = useState("");
  const [bccEmails, setBccEmails] = useState("");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<{ name: string; base64: string; contentType: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    for (const file of Array.from(files)) {
      if (file.size > 10 * 1024 * 1024) {
        setError(`File "${file.name}" exceeds 10MB limit`);
        continue;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(",")[1];
        setAttachments((prev) => [
          ...prev,
          { name: file.name, base64, contentType: file.type || "application/octet-stream" },
        ]);
      };
      reader.readAsDataURL(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const parseEmails = (emailString: string): string[] => {
    return emailString
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  };

  const interviewTypes = [
    { value: "VIDEO", label: "Video Call (Teams)", icon: Video },
    { value: "PHONE", label: "Phone Interview", icon: Phone },
    { value: "IN_PERSON", label: "In Person", icon: User },
  ];

  const durationOptions = [
    { value: 30, label: "30 minutes" },
    { value: 45, label: "45 minutes" },
    { value: 60, label: "1 hour" },
    { value: 90, label: "1.5 hours" },
    { value: 120, label: "2 hours" },
  ];

  const handleSchedule = async () => {
    if (!scheduledDate || !scheduledTime) {
      setError("Please select date and time");
      return;
    }

    const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}`);
    if (scheduledAt <= new Date()) {
      setError("Interview time must be in the future");
      return;
    }

    setIsScheduling(true);
    setError(null);

    try {
      const res = await fetch(`/api/applications/${applicationId}/interviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: interviewType,
          scheduledAt: scheduledAt.toISOString(),
          durationMinutes,
          notes: notes.trim() || undefined,
          sendInvite,
          location: location.trim() || undefined,
          ccEmails: parseEmails(ccEmails),
          bccEmails: parseEmails(bccEmails),
          extraAttachments: attachments.map((a) => ({
            name: a.name,
            contentType: a.contentType,
            contentBytes: a.base64,
          })),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        onSuccess();
      } else {
        setError(data.error || "Failed to schedule interview");
      }
    } catch (err) {
      console.error("Schedule interview failed:", err);
      setError("An error occurred. Please try again.");
    } finally {
      setIsScheduling(false);
    }
  };

  // Local date, so the earliest selectable day matches the user's calendar
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-modal max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line flex-shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-ink">Schedule Interview</h2>
            <p className="text-sm text-ink-muted">
              {candidateName} - {jobTitle}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-ink-soft hover:text-ink-muted p-1"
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
            <label className="block text-sm font-medium text-ink mb-2">
              Interview Type
            </label>
            <div className="grid grid-cols-3 gap-2">
              {interviewTypes.map((type) => {
                const Icon = type.icon;
                return (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setInterviewType(type.value)}
                    className={`flex flex-col items-center gap-1 p-3 border rounded-lg transition-colors ${
                      interviewType === type.value
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                        : "border-line hover:border-line"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs font-medium">{type.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              min={today}
              className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">
              Time <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                value={scheduledTime.split(":")[0]}
                onChange={(e) => {
                  const hour = e.target.value;
                  const minute = scheduledTime.split(":")[1] || "00";
                  setScheduledTime(`${hour}:${minute}`);
                }}
                className="flex-1 px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
              >
                {Array.from({ length: 13 }, (_, i) => i + 8).map((hour) => (
                  <option key={hour} value={hour.toString().padStart(2, "0")}>
                    {new Date(2000, 0, 1, hour).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      hour12: true,
                    })}
                  </option>
                ))}
              </select>
              <span className="text-ink-muted font-medium">:</span>
              <select
                value={scheduledTime.split(":")[1] || "00"}
                onChange={(e) => {
                  const hour = scheduledTime.split(":")[0] || "09";
                  setScheduledTime(`${hour}:${e.target.value}`);
                }}
                className="flex-1 px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
              >
                {["00", "15", "30", "45"].map((minute) => (
                  <option key={minute} value={minute}>
                    {minute}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-ink-muted mt-2">
              Selected: {new Date(`2000-01-01T${scheduledTime}`).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              })}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Duration
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
            >
              {durationOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {interviewType === "IN_PERSON" && (
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Office address or meeting room..."
                className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any notes or instructions for the interview..."
              rows={3}
              className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30 resize-none"
            />
          </div>

          {/* CC/BCC Fields */}
          <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowCcBcc(!showCcBcc)}
                className="text-sm text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
              >
                {showCcBcc ? "Hide" : "Add"} CC/BCC
              </button>

              {showCcBcc && (
                <div className="space-y-3 p-3 bg-surface rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      CC (separate multiple emails with commas)
                    </label>
                    <input
                      type="text"
                      value={ccEmails}
                      onChange={(e) => setCcEmails(e.target.value)}
                      placeholder="manager@company.com, hr@company.com"
                      className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      BCC (separate multiple emails with commas)
                    </label>
                    <input
                      type="text"
                      value={bccEmails}
                      onChange={(e) => setBccEmails(e.target.value)}
                      placeholder="records@company.com"
                      className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

          {/* Attachments Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-ink">
                Attachments (optional)
              </label>
              <span className="text-xs text-ink-muted">Max 10MB per file</span>
            </div>

            <div className="border-2 border-dashed border-line rounded-lg p-4 text-center hover:border-emerald-400 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-2 w-full text-ink-muted hover:text-emerald-600"
              >
                <Upload className="w-6 h-6" />
                <span className="text-sm">Click to upload files</span>
                <span className="text-xs text-ink-soft">PDF, DOC, DOCX, TXT, PNG, JPG</span>
              </button>
            </div>

            {attachments.length > 0 && (
              <div className="space-y-2">
                {attachments.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-2 bg-surface rounded-lg"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-4 h-4 text-ink-soft flex-shrink-0" />
                      <span className="text-sm text-ink truncate">{file.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(index)}
                      className="p-1 text-ink-soft hover:text-red-500 flex-shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {interviewType === "VIDEO" && (
            <div className="p-3 bg-surface border border-line rounded-lg text-sm text-ink">
              A Microsoft Teams meeting link will be created automatically if your Microsoft account is connected.
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-line bg-surface rounded-b-lg flex-shrink-0">
          <button
            onClick={onClose}
            disabled={isScheduling}
            className="px-4 py-2 text-ink border border-line rounded-lg hover:bg-surface disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSchedule}
            disabled={!scheduledDate || !scheduledTime || isScheduling}
            className="px-4 py-2 bg-ink text-white rounded-lg hover:bg-ink/85 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isScheduling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scheduling...
              </>
            ) : (
              <>
                <Calendar className="w-4 h-4" />
                Schedule Interview
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
