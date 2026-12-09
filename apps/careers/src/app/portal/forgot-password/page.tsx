"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, ArrowLeft, CheckCircle } from "lucide-react";
import { AuthShell, authInputClass, authLabelClass } from "@/components/portal/AuthShell";

export default function ForgotPasswordPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [email, setEmail] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const response = await fetch("/api/portal/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "We couldn't send the reset email. Please try again.");
      }
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the reset email. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Candidate portal"
      headline="See where every application stands."
      copy="Check your status, upcoming interviews, and messages from the hiring team, all in one place."
    >
      {success ? (
        <div className="flex flex-col gap-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Check your email</h2>
            <p className="text-[15px] text-ink-muted">
              If an account exists for <span className="font-medium text-ink">{email}</span>, a reset link is on its way.
              The link expires in 1 hour. If it doesn&apos;t arrive, check your spam folder.
            </p>
          </div>
          <Link href="/portal/login" className="btn-secondary w-full">
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h2 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Reset your password</h2>
            <p className="text-[15px] text-ink-muted">Enter your email and we&apos;ll send you a link to set a new one.</p>
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5">
              <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className={authLabelClass}>Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className={authInputClass}
                placeholder="name@example.com"
              />
            </div>

            <button type="submit" disabled={isLoading} className="btn-primary w-full">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? "Sending…" : "Send reset link"}
            </button>
          </form>

          <p className="text-center text-[14px] text-ink-muted">
            Remembered it?{" "}
            <Link href="/portal/login" className="font-medium text-primary hover:text-primary-hover">
              Sign in
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
