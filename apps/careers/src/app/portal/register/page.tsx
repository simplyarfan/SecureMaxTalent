"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, AlertCircle, Eye, EyeOff, Check } from "lucide-react";
import { clsx } from "clsx";
import { AuthShell, AuthDivider, OAuthButtons, authInputClass, authLabelClass } from "@/components/portal/AuthShell";

const MIN_PASSWORD_LENGTH = 8;

function passwordChecks(password: string) {
  return [
    { met: password.length >= MIN_PASSWORD_LENGTH, text: `${MIN_PASSWORD_LENGTH}+ characters` },
    { met: /[A-Z]/.test(password), text: "Uppercase letter" },
    { met: /[a-z]/.test(password), text: "Lowercase letter" },
    { met: /[0-9]/.test(password), text: "Number" },
  ];
}

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl");
  const returnSuffix = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : "";

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const checks = passwordChecks(formData.password);
  const allChecksMet = checks.every((c) => c.met);
  const mismatch = formData.confirmPassword.length > 0 && formData.password !== formData.confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("The passwords don't match.");
      return;
    }
    if (!allChecksMet) {
      setError("Your password doesn't meet the requirements yet.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/portal/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone || undefined,
          password: formData.password,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "We couldn't create your account. Please try again.");
      }

      // New users add their CV next, then continue where they came from
      router.push(`/portal/onboarding${returnSuffix}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't create your account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Candidate account"
      headline="Apply once. Follow every step."
      copy="Save your CV, apply to roles in a few clicks, and see where each application stands, including interview times."
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Create your account</h2>
          <p className="text-[15px] text-ink-muted">It takes about a minute. You can add your CV next.</p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5">
            <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <OAuthButtons returnUrl={returnUrl} />
        <AuthDivider label="or with email" />

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fullName" className={authLabelClass}>Full name</label>
            <input
              id="fullName"
              type="text"
              name="fullName"
              value={formData.fullName}
              onChange={handleInputChange}
              required
              autoComplete="name"
              className={authInputClass}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={authLabelClass}>Email</label>
            <input
              id="email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              required
              autoComplete="email"
              className={authInputClass}
              placeholder="name@example.com"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="phone" className={authLabelClass}>
              Phone <span className="font-normal text-ink-soft">(optional)</span>
            </label>
            <input
              id="phone"
              type="tel"
              name="phone"
              value={formData.phone}
              onChange={handleInputChange}
              autoComplete="tel"
              className={authInputClass}
              placeholder="+966 5X XXX XXXX"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className={authLabelClass}>Password</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                required
                autoComplete="new-password"
                aria-describedby="password-rules"
                className={`${authInputClass} pr-12`}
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
            <ul id="password-rules" className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {checks.map((c) => (
                <li
                  key={c.text}
                  className={clsx("flex items-center gap-1.5 text-[13px]", c.met ? "text-ink" : "text-ink-soft")}
                >
                  <Check className={clsx("h-3.5 w-3.5", c.met ? "text-emerald-600" : "text-line")} />
                  {c.text}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirmPassword" className={authLabelClass}>Confirm password</label>
            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleInputChange}
              required
              autoComplete="new-password"
              aria-invalid={mismatch}
              aria-describedby={mismatch ? "confirm-error" : undefined}
              className={clsx(authInputClass, mismatch && "border-red-400")}
            />
            {mismatch && (
              <p id="confirm-error" className="text-[13px] text-red-700">The passwords don&apos;t match.</p>
            )}
          </div>

          <button type="submit" disabled={isLoading} className="btn-primary mt-1 w-full">
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            {isLoading ? "Creating account…" : "Create account"}
          </button>

          <p className="text-[13px] leading-relaxed text-ink-muted">
            By creating an account you agree to the{" "}
            <Link href="/legal/terms" className="text-ink underline underline-offset-2">Terms of Service</Link> and{" "}
            <Link href="/legal/privacy" className="text-ink underline underline-offset-2">Privacy Policy</Link>.
          </p>
        </form>

        <p className="text-center text-[14px] text-ink-muted">
          Already have an account?{" "}
          <Link href={`/portal/login${returnSuffix}`} className="font-medium text-primary hover:text-primary-hover">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

function LoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <Loader2 className="h-6 w-6 animate-spin text-ink-soft" />
    </div>
  );
}

export default function PortalRegisterPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <RegisterContent />
    </Suspense>
  );
}
