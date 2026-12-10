"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import useSWR from "swr";

import { AuthShell, AuthStatus } from "@/components/portal/AuthShell";
import { PasswordFields, passwordProblem } from "@/components/portal/PasswordFields";

const REDIRECT_DELAY_MS = 1500;
const NEXT_STEP = "/portal/onboarding";

const SHELL = {
  eyebrow: "Almost done",
  headline: "One login for every application.",
  copy: "Add a password so you can sign in with your email too, not just Google or Microsoft.",
};

export default function SetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Only signed-in candidates can set a password here
  const { data: userData, isLoading: isLoadingUser } = useSWR<{ success?: boolean }>("/api/portal/auth/me");

  useEffect(() => {
    if (!isLoadingUser && !userData?.success) router.push("/portal/login");
  }, [userData, isLoadingUser, router]);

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
      const response = await fetch("/api/portal/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't save your password");
      setDone(true);
      setTimeout(() => router.push(NEXT_STEP), REDIRECT_DELAY_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't save your password");
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingUser) return <div className="min-h-screen bg-white" />;

  if (done) {
    return (
      <AuthShell {...SHELL}>
        <AuthStatus tone="done" title="Password saved" body="Taking you to your profile now." />
      </AuthShell>
    );
  }

  return (
    <AuthShell {...SHELL}>
      <h2 className="text-[28px] font-semibold tracking-[-0.03em] text-ink">Set a password</h2>
      <p className="mt-2 text-[15px] text-ink-muted">You can skip this and do it later from Account settings.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3 text-[14px] text-primary-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}
        <PasswordFields password={password} confirm={confirm} onPasswordChange={setPassword} onConfirmChange={setConfirm} />
        <div className="flex flex-col gap-2">
          <button type="submit" disabled={isLoading} className="btn-primary h-[46px] w-full">
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {isLoading ? "Saving" : "Save password"}
          </button>
          <button type="button" onClick={() => router.push(NEXT_STEP)} className="btn-ghost h-[46px] w-full">
            Skip for now
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
