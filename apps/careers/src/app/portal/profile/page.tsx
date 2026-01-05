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

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Not authenticated");
  return res.json();
};

export default function PortalProfilePage() {
  const router = useRouter();

  const { data, isLoading, error, mutate } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    fetcher
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailResendMessage, setEmailResendMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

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

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto" />
            <p className="mt-4 text-slate-600">Loading settings...</p>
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
      </div>
    </PortalLayout>
  );
}
