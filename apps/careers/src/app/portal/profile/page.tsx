"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  User,
  Mail,
  Phone,
  Loader2,
  Save,
  AlertCircle,
  CheckCircle2,
  Settings,
  Shield,
  Key,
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
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Page Header Skeleton */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-slate-200 animate-pulse" />
              <div>
                <div className="h-7 w-40 bg-slate-200 rounded animate-pulse" />
                <div className="h-4 w-56 bg-slate-200 rounded mt-2 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Personal Information Card Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-slate-200 rounded animate-pulse" />
                <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6 space-y-5">
              {[1, 2, 3].map((i) => (
                <div key={i}>
                  <div className="h-4 w-24 bg-slate-200 rounded mb-2 animate-pulse" />
                  <div className="h-12 w-full bg-slate-200 rounded-lg animate-pulse" />
                </div>
              ))}
              <div className="h-10 w-32 bg-slate-200 rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Email Verification Card Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-slate-200 rounded animate-pulse" />
                <div className="h-5 w-36 bg-slate-200 rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6">
              <div className="h-16 w-full bg-slate-200 rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Password Card Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-slate-200 rounded animate-pulse" />
                <div className="h-5 w-24 bg-slate-200 rounded animate-pulse" />
              </div>
            </div>
            <div className="p-6">
              <div className="h-4 w-72 bg-slate-200 rounded mb-4 animate-pulse" />
              <div className="h-10 w-48 bg-slate-200 rounded-lg animate-pulse" />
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

  return (
    <PortalLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
              <Settings className="w-5 h-5 text-slate-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
              <p className="text-slate-600">Manage your profile and preferences</p>
            </div>
          </div>
        </div>

        {/* Profile Form */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-slate-600" />
              <h2 className="text-lg font-semibold text-slate-900">Personal Information</h2>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {saveError && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-sm text-red-600">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                {saveError}
              </div>
            )}

            {saveSuccess && (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3 text-sm text-green-600">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                Profile updated successfully
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleInputChange}
                  className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                  placeholder="Your full name"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">Email address cannot be changed</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  placeholder="+966 XX XXX XXXX"
                  className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className={clsx(
                  "inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white font-medium rounded-lg transition-all",
                  isSaving ? "opacity-50 cursor-not-allowed" : "hover:bg-primary-hover shadow-sm hover:shadow"
                )}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Email Verification */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-slate-600" />
              <h2 className="text-lg font-semibold text-slate-900">Email Verification</h2>
            </div>
          </div>

          <div className="p-6">
            {user.isEmailVerified ? (
              <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-lg">
                <CheckCircle2 className="w-6 h-6 text-green-600 flex-shrink-0" />
                <div>
                  <p className="font-medium text-green-800">Email Verified</p>
                  <p className="text-sm text-green-600">Your email address has been verified successfully.</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-amber-800">Email Not Verified</p>
                    <p className="text-sm text-amber-600">Please verify your email to receive application updates.</p>
                  </div>
                </div>

                {emailResendMessage && (
                  <div className={clsx(
                    "p-4 rounded-lg flex items-center gap-3 text-sm",
                    emailResendMessage.type === "success"
                      ? "bg-green-50 border border-green-200 text-green-600"
                      : "bg-red-50 border border-red-200 text-red-600"
                  )}>
                    {emailResendMessage.type === "success" ? (
                      <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                    ) : (
                      <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    )}
                    {emailResendMessage.text}
                  </div>
                )}

                <button
                  onClick={handleResendVerification}
                  disabled={resendingEmail}
                  className={clsx(
                    "inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors",
                    resendingEmail
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                  )}
                >
                  {resendingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
                  {resendingEmail ? "Sending..." : "Resend Verification Email"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Password */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
            <div className="flex items-center gap-2">
              <Key className="w-5 h-5 text-slate-600" />
              <h2 className="text-lg font-semibold text-slate-900">Password</h2>
            </div>
          </div>

          <div className="p-6">
            <p className="text-sm text-slate-600 mb-4">
              Want to change your password? Request a password reset link.
            </p>
            <a
              href="/portal/forgot-password"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <Key className="w-4 h-4" />
              Request Password Reset
            </a>
          </div>
        </div>

        {/* Danger Zone - Delete Account */}
        <div className="bg-white rounded-xl border border-red-200 overflow-hidden mt-6">
          <div className="px-6 py-4 border-b border-red-100 bg-red-50">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <h2 className="text-lg font-semibold text-red-900">Danger Zone</h2>
            </div>
          </div>

          <div className="p-6">
            <h3 className="font-medium text-slate-900 mb-2">Delete Account</h3>
            <p className="text-sm text-slate-600 mb-4">
              Once you delete your account, there is no going back. Your profile information will be removed.
              You can choose to withdraw all your active applications before deletion.
            </p>
            <button
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Account
            </button>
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
              <div className="flex items-center justify-between p-6 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">Delete Account</h3>
                </div>
                <button
                  onClick={closeDeleteModal}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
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
                        <label className="block text-sm font-medium text-slate-700 mb-3">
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
                                  : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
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
                              <span className="text-sm text-slate-700">{reason}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Text input for "Other" reason */}
                      {deleteReason === "Other" && (
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">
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
                            className="w-full px-4 py-3 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none"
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
              <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
                <button
                  onClick={closeDeleteModal}
                  disabled={isDeleting}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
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
