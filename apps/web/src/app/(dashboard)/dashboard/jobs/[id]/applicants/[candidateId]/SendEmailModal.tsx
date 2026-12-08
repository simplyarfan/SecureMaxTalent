"use client";

import { useState, useEffect } from "react";
import { X, Send, Loader2 } from "lucide-react";
import { generateGeneralEmail } from "@/lib/email-templates";
import type { ApplicationData } from "./types";

export default function SendEmailModal({
  applicationId,
  candidateName,
  candidateEmail,
  jobTitle,
  onClose,
  onSuccess,
  isSending,
  setIsSending,
  application,
  currentUser,
  stageChangeContext,
}: {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  onClose: () => void;
  onSuccess: () => void;
  isSending: boolean;
  setIsSending: (value: boolean) => void;
  application?: ApplicationData | null;
  currentUser?: { fullName?: string; email?: string } | null;
  stageChangeContext?: string | null;
}) {
  const [subject, setSubject] = useState(`Regarding your application for ${jobTitle}`);
  const [content, setContent] = useState("");
  const [ccEmails, setCcEmails] = useState("");
  const [bccEmails, setBccEmails] = useState("");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (stageChangeContext) {
      const stageLabels: Record<string, string> = {
        NEW: "New Application",
        SCREENING: "Application Review",
        INTERVIEW: "Interview",
        OFFERED: "Job Offer",
        HIRED: "Welcome Aboard",
        REJECTED: "Application Update",
      };
      const stageLabel = stageLabels[stageChangeContext] || stageChangeContext;
      setSubject(`${stageLabel} - ${jobTitle}`);

      if (stageChangeContext === "SCREENING") {
        setContent(`Dear ${candidateName},\n\nThank you for your application for the ${jobTitle} position. We are pleased to inform you that your application has been moved forward to our screening stage.\n\nOur team will review your qualifications and experience, and we will be in touch soon with next steps.\n\nBest regards`);
      } else if (stageChangeContext === "INTERVIEW") {
        setContent(`Dear ${candidateName},\n\nWe would like to invite you for an interview for the ${jobTitle} position. Please let us know your availability and we will schedule a convenient time.\n\nBest regards`);
      } else if (stageChangeContext === "OFFERED") {
        setContent(`Dear ${candidateName},\n\nCongratulations! We are excited to inform you that you have been selected for the ${jobTitle} position.\n\nPlease find the offer details below, and let us know if you have any questions.\n\nBest regards`);
      } else if (stageChangeContext === "HIRED") {
        setContent(`Dear ${candidateName},\n\nWelcome to the team! We are thrilled to have you join us as ${jobTitle}.\n\nWe will be in touch shortly with onboarding information and next steps.\n\nBest regards`);
      } else if (stageChangeContext === "REJECTED") {
        setContent(`Dear ${candidateName},\n\nThank you for your interest in the ${jobTitle} position and for taking the time to apply.\n\nAfter careful consideration, we have decided to move forward with other candidates. We appreciate your effort and encourage you to apply for future openings.\n\nBest regards`);
      }
    }
  }, [stageChangeContext, jobTitle, candidateName]);

  const generatePreviewHTML = (): string => {
    const senderName = currentUser?.fullName || "The Hiring Team";
    const companyName = "SecureMax";
    const companyLogoUrl = typeof window !== 'undefined'
      ? `${window.location.origin}/brand/securemax-logo.png`
      : "/brand/securemax-logo.png";

    return generateGeneralEmail({
      candidateName,
      candidateEmail: candidateEmail || "",
      jobTitle,
      companyName,
      companyLogoUrl,
      senderName,
      senderTitle: "Talent Acquisition",
      subject: subject || "Message",
      messageBody: content || "Your message content will appear here...",
    });
  };

  const parseEmails = (emailString: string): string[] => {
    return emailString
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  };

  const handleSend = async () => {
    if (!subject.trim() || !content.trim()) {
      setError("Subject and content are required");
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      const htmlContent = generatePreviewHTML();

      const res = await fetch(`/api/applications/${applicationId}/communication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          content: htmlContent,
          templateType: "GENERAL",
          ccEmails: parseEmails(ccEmails),
          bccEmails: parseEmails(bccEmails),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        onSuccess();
      } else {
        setError(data.error || "Failed to send email");
      }
    } catch (err) {
      console.error("Send email failed:", err);
      setError("An error occurred. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-7xl bg-white rounded-lg shadow-xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {stageChangeContext ? `Notify Candidate - Stage Change` : `Send Email`}
            </h2>
            <p className="text-sm text-gray-500">
              To: {candidateName} ({candidateEmail})
              {stageChangeContext && (
                <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                  Moved to {stageChangeContext}
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main content - side by side */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left side - Form */}
          <div className="w-1/2 p-6 space-y-4 overflow-y-auto border-r">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              />
            </div>

            {/* CC/BCC Toggle and Fields */}
            <div>
              <button
                type="button"
                onClick={() => setShowCcBcc(!showCcBcc)}
                className="text-sm text-green-600 hover:text-green-700 font-medium flex items-center gap-1"
              >
                {showCcBcc ? "− Hide CC/BCC" : "+ Add CC/BCC"}
              </button>

              {showCcBcc && (
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      CC (separate multiple with commas)
                    </label>
                    <input
                      type="text"
                      value={ccEmails}
                      onChange={(e) => setCcEmails(e.target.value)}
                      placeholder="cc@example.com, another@example.com"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      BCC (separate multiple with commas)
                    </label>
                    <input
                      type="text"
                      value={bccEmails}
                      onChange={(e) => setBccEmails(e.target.value)}
                      placeholder="bcc@example.com"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Content <span className="text-red-500">*</span>
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your email content here..."
                rows={10}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 resize-none"
              />
            </div>
          </div>

          {/* Right side - Preview */}
          <div className="w-1/2 bg-gray-100 overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-gray-200 border-b flex items-center justify-between flex-shrink-0">
              <span className="text-sm font-medium text-gray-700">Email Preview</span>
              <span className="text-xs text-gray-500">Live preview of how the email will appear</span>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <iframe
                srcDoc={generatePreviewHTML()}
                className="w-full h-full min-h-[500px] bg-white rounded-lg shadow-sm border"
                title="Email Preview"
                sandbox="allow-same-origin"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50 rounded-b-lg flex-shrink-0">
          <button
            onClick={onClose}
            disabled={isSending}
            className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={
              !subject.trim() ||
              !content.trim() ||
              isSending
            }
            className="px-4 py-2 bg-ink text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Email
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
