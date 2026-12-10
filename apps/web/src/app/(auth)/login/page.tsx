"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, AlertCircle, CheckCircle, RefreshCw } from "lucide-react";

// Messages for errors the Microsoft sign-in sends back in ?error=
const MICROSOFT_ERRORS: Record<string, string> = {
  account_inactive: "This account has been deactivated. Ask your admin to turn it back on.",
  email_not_allowed: "Only SecureMax work accounts can sign in here. Use your company Microsoft account.",
  microsoft_not_configured: "Microsoft sign-in isn't set up yet. Use your email and password for now.",
  microsoft_login_failed: "Microsoft sign-in failed. Please try again.",
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verified = searchParams.get("verified") === "true";
  const errorParam = searchParams.get("error");
  const signedOut = searchParams.get("signedOut") === "1";
  const expired = searchParams.get("expired") === "1";
  // Only ever send people back inside the dashboard, never to another site
  const redirectParam = searchParams.get("redirect");
  const nextPath = redirectParam && redirectParam.startsWith("/dashboard") && !redirectParam.startsWith("//") ? redirectParam : "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(errorParam ? (MICROSOFT_ERRORS[errorParam] ?? "Microsoft sign-in failed. Please try again.") : "");
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  // Warm up Neon DB connection while user types credentials
  useEffect(() => {
    // Discard the body so the connection is released straight away
    fetch("/api/warmup")
      .then((res) => res.body?.cancel())
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNeedsVerification(false);
    setResendSuccess(false);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember }),
      });

      const data = await response.json();

      if (!data.success) {
        const errorMessage = data.error || "Login failed";
        setError(errorMessage);
        // Check if error is about email verification
        if (errorMessage.toLowerCase().includes("verify your email")) {
          setNeedsVerification(true);
        }
        setLoading(false);
        return;
      }

      // Back to where they were going; replace so Back doesn't return to the sign-in form
      router.replace(nextPath);
    } catch (err) {
      setError("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email) {
      setError("Please enter your email address first.");
      return;
    }

    setResendLoading(true);
    setResendSuccess(false);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (data.success) {
        setResendSuccess(true);
        setError("");
        setNeedsVerification(false);
      } else {
        setError(data.error || "Failed to resend verification email.");
      }
    } catch (err) {
      setError("Failed to resend verification email. Please try again.");
    } finally {
      setResendLoading(false);
    }
  };

  const inputClass =
    "h-[46px] w-full rounded-[10px] border border-[#c6c6cd] px-3.5 text-[15px] text-ink transition-colors placeholder:text-ink-soft focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Sign in</h2>
        <p className="text-[15px] text-ink-muted">Use your SecureMax work account.</p>
      </div>

      {(signedOut || expired) && !error && (
        <div role="status" className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3.5">
          <CheckCircle className="h-5 w-5 flex-shrink-0 text-ink-muted" />
          <p className="text-sm text-ink">
            {expired ? "Your session ended. Sign in again to carry on." : "You've signed out."}
          </p>
        </div>
      )}

      {verified && (
        <div role="status" className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
          <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-600" />
          <p className="text-sm text-emerald-800">Email verified. You can sign in now.</p>
        </div>
      )}

      {resendSuccess && (
        <div role="status" className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
          <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-600" />
          <p className="text-sm text-emerald-800">Verification email sent. Check your inbox and spam folder.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3.5">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
          {needsVerification && (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resendLoading}
              className="btn btn-secondary mt-3 w-full"
            >
              <RefreshCw className={resendLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              {resendLoading ? "Sending…" : "Resend verification email"}
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => (window.location.href = `/api/auth/microsoft/login${remember ? "?remember=1" : ""}`)}
        className="btn btn-outline btn-lg w-full gap-2.5"
      >
        <svg className="h-[18px] w-[18px]" viewBox="0 0 21 21" aria-hidden="true">
          <rect x="1" y="1" width="9" height="9" fill="#F25022" />
          <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
          <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
          <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
        Continue with Microsoft
      </button>

      <div className="flex items-center gap-3 text-[13px] text-[#6b6b74]">
        <div className="h-px flex-1 bg-line" />
        or with email
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[14px] font-medium text-ink">
            Work email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="name@securemaxtech.com"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="text-[14px] font-medium text-ink">
              Password
            </label>
            <Link href="/forgot-password" className="text-[14px] font-medium text-primary hover:text-primary-hover">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputClass} pr-12`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <label className="-mt-1 flex cursor-pointer items-start gap-2.5 text-[14px] text-ink">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-line text-ink focus:ring-ink/20"
          />
          <span>
            Keep me signed in
            <span className="block text-[13px] text-ink-muted">For 30 days on this device. Leave it off on shared computers.</span>
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary btn-lg w-full"
        >
          {loading && <RefreshCw className="h-4 w-4 animate-spin" />}
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="text-center text-[14px] text-ink-muted">
        New to SecureMax Talent?{" "}
        <Link href="/register" className="font-medium text-primary hover:text-primary-hover">
          Create an account
        </Link>
      </p>
    </div>
  );
}

function LoginFormFallback() {
  return (
    <div className="bg-white animate-pulse">
      <div className="text-center mb-8">
        <div className="h-8 w-48 bg-line rounded mx-auto" />
        <div className="h-4 w-36 bg-line rounded mx-auto mt-2" />
      </div>
      <div className="space-y-5">
        <div className="h-12 bg-line rounded" />
        <div className="h-12 bg-line rounded" />
        <div className="h-12 bg-line rounded" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  );
}
