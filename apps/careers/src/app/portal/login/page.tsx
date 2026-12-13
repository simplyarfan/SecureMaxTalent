"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle, ArrowLeft } from "lucide-react";
import { AuthShell, AuthDivider, OAuthButtons, authInputClass, authLabelClass } from "@/components/portal/AuthShell";
import { safeReturnPath } from "@/lib/safe-return";

// Matches LOGIN_CODE_LENGTH and the resend cooldown on the server
const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;
const MIN_NAME_LENGTH = 2;
const ONE_SECOND_MS = 1000;

type Step = "email" | "code" | "name";

interface ApiResult {
  success: boolean;
  error?: string;
  retryAfter?: number;
  data?: { needsName?: boolean; suggestedName?: string | null; isNew?: boolean };
}

async function post(url: string, body: Record<string, string>): Promise<{ ok: boolean; result: ApiResult }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json()) as ApiResult;
  return { ok: response.ok, result };
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = safeReturnPath(searchParams.get("returnUrl"), "");

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // Countdown for "Send a new code"
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), ONE_SECOND_MS);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
    if (step === "name") nameRef.current?.focus();
  }, [step]);

  // New accounts go through onboarding (add a CV) first, then on to where they were going
  const finish = (isNew = false) => {
    const next = returnUrl || "/portal";
    router.push(isNew ? `/portal/onboarding?returnUrl=${encodeURIComponent(next)}` : next);
    router.refresh();
  };

  const sendCode = async () => {
    setIsLoading(true);
    setError("");
    try {
      const { ok, result } = await post("/api/portal/auth/code/send", { email });
      if (!ok) {
        if (result.retryAfter) setResendIn(result.retryAfter);
        throw new Error(result.error || "We couldn't send the code. Please try again.");
      }
      setCode("");
      setStep("code");
      setResendIn(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send the code. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const verify = async (value: string, name?: string) => {
    setIsLoading(true);
    setError("");
    try {
      const { ok, result } = await post("/api/portal/auth/code/verify", {
        email,
        code: value,
        ...(name ? { fullName: name } : {}),
      });
      if (!ok) throw new Error(result.error || "That code isn't right.");
      if (result.data?.needsName) {
        if (result.data.suggestedName) setFullName(result.data.suggestedName);
        setStep("name");
        return;
      }
      finish(result.data?.isNew === true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code isn't right.");
      if (step === "code") {
        setCode("");
        codeRef.current?.focus();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const onCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    setError("");
    // Submit as soon as the last digit is in, including when pasted or filled from Messages
    if (digits.length === CODE_LENGTH && !isLoading) void verify(digits);
  };

  const heading =
    step === "email" ? "Sign in or join" : step === "code" ? "Check your email" : "What's your name?";
  const subheading =
    step === "email" ? (
      "We'll email you a 6 digit code. No password to remember."
    ) : step === "code" ? (
      <>
        We sent a code to <span className="font-medium text-ink">{email}</span>.
      </>
    ) : (
      "You're new here. This is the name the hiring team will see."
    );

  return (
    <AuthShell
      eyebrow="Candidate portal"
      headline="See where every application stands."
      copy="Check your status, upcoming interviews, and messages from the hiring team, all in one place."
    >
      <div className="flex flex-col gap-5">
        {step !== "email" && (
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setError("");
            }}
            className="-ml-1 inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Use a different email
          </button>
        )}

        <div className="flex flex-col gap-2">
          <h2 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">{heading}</h2>
          <p className="text-[15px] text-ink-muted">{subheading}</p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5">
            <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {step === "email" && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendCode();
              }}
              className="flex flex-col gap-5"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className={authLabelClass}>Email</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  required
                  autoComplete="email"
                  autoFocus
                  className={authInputClass}
                  placeholder="name@example.com"
                />
              </div>
              <button type="submit" disabled={isLoading} className="btn-primary w-full">
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                {isLoading ? "Sending…" : "Email me a code"}
              </button>
            </form>
            <AuthDivider label="or continue with" />
            <OAuthButtons returnUrl={returnUrl || null} />
          </>
        )}

        {step === "code" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === CODE_LENGTH) void verify(code);
            }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="code" className={authLabelClass}>6 digit code</label>
              <input
                ref={codeRef}
                id="code"
                name="code"
                value={code}
                onChange={(e) => onCodeChange(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={CODE_LENGTH}
                required
                aria-invalid={!!error}
                className={`${authInputClass} h-[56px] text-center font-mono text-[26px] font-semibold tracking-[0.5em]`}
                placeholder="••••••"
              />
            </div>
            <button type="submit" disabled={isLoading || code.length !== CODE_LENGTH} className="btn-primary w-full">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? "Checking…" : "Continue"}
            </button>
            <p className="text-center text-[14px] text-ink-muted">
              Didn&apos;t get it? Check spam, or{" "}
              {resendIn > 0 ? (
                <span>send a new code in {resendIn}s</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendCode()}
                  className="font-medium text-primary hover:text-primary-hover"
                >
                  send a new code
                </button>
              )}
              .
            </p>
          </form>
        )}

        {step === "name" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verify(code, fullName.trim());
            }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="fullName" className={authLabelClass}>Full name</label>
              <input
                ref={nameRef}
                id="fullName"
                name="fullName"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError("");
                }}
                required
                minLength={MIN_NAME_LENGTH}
                autoComplete="name"
                className={authInputClass}
              />
            </div>
            <button type="submit" disabled={isLoading || fullName.trim().length < MIN_NAME_LENGTH} className="btn-primary w-full">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? "Creating your account…" : "Create my account"}
            </button>
          </form>
        )}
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

export default function PortalLoginPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <LoginContent />
    </Suspense>
  );
}
