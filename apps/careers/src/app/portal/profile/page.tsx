"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";

interface UserData {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
}

// Account deletion reasons
const DELETION_REASONS = [
  "Found a job through another platform",
  "No longer looking for work",
  "Privacy concerns",
  "Too many emails/notifications",
  "Not finding relevant job opportunities",
  "Moving to a different industry",
  "Taking a career break",
  "Other",
];

interface ProfileSettingsClientProps {
  initialData?: { success: boolean; data: UserData } | null;
}

export default function ProfileSettingsClient() {
  const router = useRouter();

  const { data, isLoading, error, mutate } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailResendMessage, setEmailResendMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Delete account state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [withdrawOnDelete, setWithdrawOnDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteReasonDetail, setDeleteReasonDetail] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
  });

  useEffect(() => {
    if (data?.data) {
      setFormData({
        fullName: data.data.fullName || "",
        phone: data.data.phone || "",
      });
    }
  }, [data]);

  useEffect(() => {
    if (error) {
      router.push("/portal/login");
    }
  }, [error, router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSaveSuccess(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError("");
    setSaveSuccess(false);

    try {
      const response = await fetch("/api/portal/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to update profile");
      }

      setSaveSuccess(true);
      mutate();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    setEmailResendMessage(null);
    try {
      const response = await fetch("/api/portal/auth/resend-verification", { method: "POST" });
      const result = await response.json();
      if (result.success) {
        setEmailResendMessage({ type: "success", text: "Verification email sent! Check your inbox." });
      } else {
        setEmailResendMessage({ type: "error", text: result.error || "Failed to send verification email" });
      }
    } catch {
      setEmailResendMessage({ type: "error", text: "Failed to send verification email" });
    } finally {
      setResendingEmail(false);
    }
  };

  const handleDeleteAccount = async () => {
    // Only validate reason if withdraw is checked
    if (withdrawOnDelete) {
      if (!deleteReason) {
        setDeleteError("Please select a reason for withdrawing your applications");
        return;
      }

      // If "Other" is selected, require detail
      if (deleteReason === "Other" && !deleteReasonDetail.trim()) {
        setDeleteError("Please provide details for your reason");
        return;
      }
    }

    setIsDeleting(true);
    setDeleteError("");

    const finalReason = withdrawOnDelete
      ? (deleteReason === "Other" ? deleteReasonDetail.trim() : deleteReason)
      : undefined;

    try {
      const response = await fetch("/api/portal/auth/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawApplications: withdrawOnDelete,
          reason: finalReason,
          reasonCategory: deleteReason,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to delete account");
      }

      // Redirect to login page
      router.push("/portal/login?deleted=true");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete account");
      setIsDeleting(false);
    }
  };

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setDeleteError("");
    setWithdrawOnDelete(false);
    setDeleteReason("");
    setDeleteReasonDetail("");
  };

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12 [&>*]:max-w-3xl">
          {/* Page Header Skeleton */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-line animate-pulse" />
              <div>
                <div className="h-7 w-40 bg-line rounded animate-pulse" />
                <div className="h-4 w-56 bg-line rounded mt-2 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Personal Information Card Skeleton */}
          <div className="bg-white rounded-2xl border border-line overflow-hidden mb-6">
            <div className="px-6 pt-5">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-line rounded animate-pulse" />
                <div className="h-5 w-40 bg-line rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6 space-y-5">
              {[1, 2, 3].map((i) => (
                <div key={i}>
                  <div className="h-4 w-24 bg-line rounded mb-2 animate-pulse" />
                  <div className="h-12 w-full bg-line rounded-lg animate-pulse" />
                </div>
              ))}
              <div className="h-10 w-32 bg-line rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Email Verification Card Skeleton */}
          <div className="bg-white rounded-2xl border border-line overflow-hidden mb-6">
            <div className="px-6 pt-5">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-line rounded animate-pulse" />
                <div className="h-5 w-36 bg-line rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6">
              <div className="h-16 w-full bg-line rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Password Card Skeleton */}
          <div className="bg-white rounded-2xl border border-line overflow-hidden">
            <div className="px-6 pt-5">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-line rounded animate-pulse" />
                <div className="h-5 w-24 bg-line rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6">
              <div className="h-4 w-72 bg-line rounded mb-4 animate-pulse" />
              <div className="h-10 w-48 bg-line rounded-lg animate-pulse" />
            </div>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (!data?.data) {
    return null;
  }

  const user = data.data;

  const initialsText = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
  const inputClass =
    "h-11 w-full rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10";

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
        <div className="max-w-4xl">
          <p className="eyebrow mb-3">Account</p>
          <h1 className="text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">Account settings</h1>
          <p className="mt-2 text-[15px] text-ink-muted">How you sign in, and how we reach you.</p>

          {/* Identity */}
          <div className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl bg-ink p-5 text-white sm:p-6">
            <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-[17px] font-semibold">
              {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : initialsText}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[18px] font-semibold">{user.fullName}</p>
              <p className="truncate text-[14px] text-[#c6c6cd]">{user.email}</p>
            </div>
            <span
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium",
                user.isEmailVerified ? "bg-white/10 text-white" : "bg-amber-400/15 text-amber-200"
              )}
            >
              {user.isEmailVerified ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
              {user.isEmailVerified ? "Email verified" : "Email not verified"}
            </span>
          </div>

          <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white">
            {/* Personal details */}
            <form onSubmit={handleSubmit} className="grid gap-6 p-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Personal details</h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">Shown to the hiring team on every application.</p>
              </div>
              <div className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="fullName" className="text-[14px] font-medium text-ink">Full name</label>
                    <input id="fullName" type="text" name="fullName" value={formData.fullName} onChange={handleInputChange} required className={inputClass} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="phone" className="text-[14px] font-medium text-ink">
                      Phone <span className="font-normal text-ink-soft">(optional)</span>
                    </label>
                    <input id="phone" type="tel" name="phone" value={formData.phone} onChange={handleInputChange} className={inputClass} placeholder="+966 5X XXX XXXX" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {saveError && <p role="alert" className="mr-auto text-[13px] text-red-700">{saveError}</p>}
                  {saveSuccess && (
                    <p role="status" className="mr-auto flex items-center gap-1.5 text-[13px] text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Saved
                    </p>
                  )}
                  <button type="submit" disabled={isSaving} className="btn-primary btn-sm">
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isSaving ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>
            </form>

            {/* Email */}
            <div className="grid gap-6 p-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Email</h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">Where status updates and interview invites go. It can&apos;t be changed.</p>
              </div>
              <div className="flex flex-col gap-3">
                <input type="email" value={user.email} disabled aria-label="Email" className={clsx(inputClass, "bg-surface text-ink-muted")} />
                {!user.isEmailVerified && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[13.5px] text-ink-muted">Verify your email so you don&apos;t miss updates.</p>
                    <button onClick={handleResendVerification} disabled={resendingEmail} className="btn-secondary btn-sm">
                      {resendingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
                      {resendingEmail ? "Sending…" : "Resend verification email"}
                    </button>
                  </div>
                )}
                {emailResendMessage && (
                  <p role="status" className={clsx("text-[13px]", emailResendMessage.type === "success" ? "text-emerald-700" : "text-red-700")}>
                    {emailResendMessage.text}
                  </p>
                )}
              </div>
            </div>

            {/* Password */}
            <div className="grid gap-6 p-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center md:gap-10">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Password</h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">We&apos;ll email you a link to set a new one.</p>
              </div>
              <div className="flex md:justify-end">
                <a href="/portal/forgot-password" className="btn-secondary btn-sm">Send reset link</a>
              </div>
            </div>

            {/* Delete account */}
            <div className="grid gap-6 p-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center md:gap-10">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">Delete account</h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">Removes your profile for good. You can withdraw open applications at the same time.</p>
              </div>
              <div className="flex md:justify-end">
                <button onClick={() => setShowDeleteModal(true)} className="btn-danger btn-sm">Delete account</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={closeDeleteModal}
          />

          {/* Modal */}
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl">
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-line">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-ink">Delete Account</h3>
                </div>
                <button
                  onClick={closeDeleteModal}
                  className="p-2 text-ink-soft hover:text-ink-muted hover:bg-black/[0.04] rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content */}
              <div className="p-6 max-h-[60vh] overflow-y-auto">
                <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg mb-4">
                  <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-red-800">This action cannot be undone</p>
                    <p className="text-sm text-red-600 mt-0.5">
                      Your profile information will be permanently deleted.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Withdraw applications option - at the top */}
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={withdrawOnDelete}
                        onChange={(e) => {
                          setWithdrawOnDelete(e.target.checked);
                          // Reset reason when unchecking
                          if (!e.target.checked) {
                            setDeleteReason("");
                            setDeleteReasonDetail("");
                          }
                        }}
                        className="mt-1 w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                      />
                      <div>
                        <span className="text-sm font-medium text-amber-800">
                          Withdraw all my active applications
                        </span>
                        <p className="text-xs text-amber-600 mt-0.5">
                          If unchecked, your applications will remain in the system but will no longer be linked to your account.
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* Reason selection - only show when withdraw is checked */}
                  {withdrawOnDelete && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-3">
                          Why are you withdrawing your applications? <span className="text-red-500">*</span>
                        </label>
                        <div className="space-y-2">
                          {DELETION_REASONS.map((reason) => (
                            <label
                              key={reason}
                              className={clsx(
                                "flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors",
                                deleteReason === reason
                                  ? "border-primary bg-primary/5"
                                  : "border-line hover:border-slate-300 hover:bg-surface"
                              )}
                            >
                              <input
                                type="radio"
                                name="deleteReason"
                                value={reason}
                                checked={deleteReason === reason}
                                onChange={(e) => {
                                  setDeleteReason(e.target.value);
                                  setDeleteError("");
                                }}
                                className="w-4 h-4 text-primary focus:ring-primary border-slate-300"
                              />
                              <span className="text-sm text-ink">{reason}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Text input for "Other" reason */}
                      {deleteReason === "Other" && (
                        <div>
                          <label className="block text-sm font-medium text-ink mb-2">
                            Please provide details <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            value={deleteReasonDetail}
                            onChange={(e) => {
                              setDeleteReasonDetail(e.target.value);
                              setDeleteError("");
                            }}
                            placeholder="Please tell us why you're leaving..."
                            rows={3}
                            className="w-full px-4 py-3 border border-line rounded-lg text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink transition-colors resize-none"
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* Error message */}
                  {deleteError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-600">{deleteError}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 p-6 border-t border-line bg-surface rounded-b-2xl">
                <button
                  onClick={closeDeleteModal}
                  disabled={isDeleting}
                  className="px-4 py-2.5 text-sm font-medium text-ink hover:text-ink hover:bg-black/[0.04] rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={(withdrawOnDelete && (!deleteReason || (deleteReason === "Other" && !deleteReasonDetail.trim()))) || isDeleting}
                  className="px-4 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Delete Account
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
