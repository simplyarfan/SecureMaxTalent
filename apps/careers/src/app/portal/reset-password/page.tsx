"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";

import { AuthShell, AuthStatus } from "@/components/portal/AuthShell";
import { PasswordFields, passwordProblem } from "@/components/portal/PasswordFields";

const SHELL = {
  eyebrow: "Account",
  headline: "Back in, in a minute.",
  copy: "Pick a new password and you'll be signed in to your applications again.",
};

function ResetPasswordContent() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch("/api/portal/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't reset your password");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't reset your password");
    } finally {
      setIsLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell {...SHELL}>
        <AuthStatus tone="problem" title="This link has expired" body="Reset links work once and only for a short time. Ask for a new one and we'll email it straight away.">
          <Link href="/portal/forgot-password" className="btn-primary w-full">
            Send a new link
          </Link>
        </AuthStatus>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell {...SHELL}>
        <AuthStatus tone="done" title="Password updated" body="Use your new password the next time you sign in.">
          <Link href="/portal/login" className="btn-primary w-full">
            Sign in
          </Link>
        </AuthStatus>
      </AuthShell>
    );
  }

  return (
    <AuthShell {...SHELL}>
      <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-ink">Choose a new password</h2>
      <p className="mt-2 text-[15px] text-ink-muted">Make it one you don&apos;t use anywhere else.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3 text-[14px] text-primary-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}
        <PasswordFields password={password} confirm={confirm} onPasswordChange={setPassword} onConfirmChange={setConfirm} />
        <button type="submit" disabled={isLoading} className="btn-primary h-[46px] w-full">
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {isLoading ? "Saving" : "Save password"}
        </button>
      </form>

      <Link href="/portal/login" className="mt-8 inline-flex items-center gap-1.5 text-[14px] text-ink-muted transition-colors hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to sign in
      </Link>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
