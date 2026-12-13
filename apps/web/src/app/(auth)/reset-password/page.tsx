"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Lock, AlertCircle, CheckCircle } from "lucide-react";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  // Invited teammates land here to choose their first password
  const isInvite = searchParams.get("invite") === "1";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [invalidToken, setInvalidToken] = useState(false);

  // Only check for missing token after mount to avoid hydration mismatch
  useEffect(() => {
    if (!token) {
      setInvalidToken(true);
    }
  }, [token]);

  // Password strength validation
  const passwordChecks = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
  };
  const allPasswordChecksPassed = Object.values(passwordChecks).every(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Invalid reset link. Please request a new password reset.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (!allPasswordChecksPassed) {
      setError("Please ensure your password meets all requirements");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error || "Password reset failed");
        setLoading(false);
        return;
      }

      setSuccess(true);
    } catch (err) {
      setError("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  if (invalidToken) {
    return (
      <div className="bg-white">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">Invalid reset link</h2>
          <p className="text-ink-muted mt-4">
            This password reset link is invalid or has expired.
          </p>
        </div>
        <Link
          href="/forgot-password"
          className="btn btn-primary btn-lg w-full mt-8"
        >
          Request new reset link
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div className="bg-white">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-6">
            <CheckCircle className="h-8 w-8 text-emerald-600" />
          </div>
          <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">
            {isInvite ? "You're all set" : "Password reset successful"}
          </h2>
          <p className="text-ink-muted mt-4">
            {isInvite
              ? "Your password is saved. Sign in to get started."
              : "Your password has been reset successfully. You can now sign in with your new password."}
          </p>
        </div>
        <Link
          href="/login"
          className="btn btn-primary btn-lg w-full mt-8"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white">
      <div className="text-center mb-8">
        <h2 className="text-[32px] font-semibold leading-[1.1] tracking-tightest text-ink">
          {isInvite ? "Choose your password" : "Reset your password"}
        </h2>
        <p className="text-ink-muted mt-2">
          {isInvite ? "You'll use it to sign in to SecureMax Talent." : "Enter your new password below."}
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
          <p className="text-red-800 text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-ink mb-1">
            New password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-ink-soft" />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-12 py-3 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30 transition-colors"
              placeholder="Create a strong password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink-muted"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>

          {/* Password requirements */}
          {password && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-medium text-ink">Password requirements:</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className={`flex items-center gap-1.5 ${passwordChecks.length ? "text-emerald-600" : "text-ink-muted"}`}>
                  {passwordChecks.length ? <CheckCircle className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 border border-current rounded-full" />}
                  8+ characters
                </div>
                <div className={`flex items-center gap-1.5 ${passwordChecks.uppercase ? "text-emerald-600" : "text-ink-muted"}`}>
                  {passwordChecks.uppercase ? <CheckCircle className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 border border-current rounded-full" />}
                  Uppercase letter
                </div>
                <div className={`flex items-center gap-1.5 ${passwordChecks.lowercase ? "text-emerald-600" : "text-ink-muted"}`}>
                  {passwordChecks.lowercase ? <CheckCircle className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 border border-current rounded-full" />}
                  Lowercase letter
                </div>
                <div className={`flex items-center gap-1.5 ${passwordChecks.number ? "text-emerald-600" : "text-ink-muted"}`}>
                  {passwordChecks.number ? <CheckCircle className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 border border-current rounded-full" />}
                  Number
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-ink mb-1">
            Confirm new password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-ink-soft" />
            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={`w-full pl-10 pr-4 py-3 border rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30 transition-colors ${
                confirmPassword && password !== confirmPassword
                  ? "border-red-300 bg-red-50"
                  : "border-line"
              }`}
              placeholder="Confirm your password"
              required
            />
          </div>
          {confirmPassword && password !== confirmPassword && (
            <p className="mt-1 text-xs text-red-600">Passwords do not match</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || !allPasswordChecksPassed}
          className="btn btn-primary btn-lg w-full"
        >
          {loading ? (
            <>
              <svg
                className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              {isInvite ? "Saving..." : "Resetting password..."}
            </>
          ) : isInvite ? (
            "Save password"
          ) : (
            "Reset password"
          )}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="bg-white">
        <div className="flex items-center justify-center py-8">
          <svg
            className="animate-spin h-8 w-8 text-ink"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        </div>
      </div>
    }>
      <ResetPasswordForm />
    </Suspense>
  );
}
