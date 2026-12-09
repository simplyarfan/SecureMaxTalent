import Link from "next/link";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { clsx } from "clsx";

// Shared frame for the candidate sign-in, sign-up and password screens.
// Same layout as the HR sign-in: dark brand panel on the left, form on the right.

interface AuthShellProps {
  eyebrow: string;
  headline: string;
  copy: string;
  children: React.ReactNode;
}

// Stages shown on the sample application card in the brand panel
const SAMPLE_STAGES = ["Applied", "Reviewed", "Interview", "Offer"] as const;
const SAMPLE_CURRENT_STAGE = 2;

export const authInputClass =
  "h-[46px] w-full rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[15px] text-ink transition-colors placeholder:text-ink-soft focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";

export const authLabelClass = "text-[14px] font-medium text-ink";

function SampleApplicationCard() {
  return (
    <div
      aria-hidden="true"
      className="w-full max-w-[440px] rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-white">SOC Analyst, Level 2</p>
          <p className="mt-0.5 text-[13px] text-[#9a9aa3]">Riyadh · Full time</p>
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white">In progress</span>
      </div>

      <ol className="mt-5 grid grid-cols-4 gap-2">
        {SAMPLE_STAGES.map((stage, i) => {
          const done = i < SAMPLE_CURRENT_STAGE;
          const current = i === SAMPLE_CURRENT_STAGE;
          return (
            <li key={stage} className="flex flex-col gap-2">
              <span
                className={clsx(
                  "h-1 rounded-full",
                  done ? "bg-white/70" : current ? "bg-primary-500" : "bg-white/15"
                )}
              />
              <span
                className={clsx(
                  "flex items-center gap-1 text-[12px]",
                  current ? "font-medium text-white" : done ? "text-[#c6c6cd]" : "text-[#6b6b74]"
                )}
              >
                {done && <Check className="h-3 w-3" />}
                {stage}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex items-center justify-between rounded-xl bg-white/[0.06] px-4 py-3">
        <div>
          <p className="text-[12px] text-[#9a9aa3]">Next step</p>
          <p className="text-[14px] font-medium text-white">Technical interview</p>
        </div>
        <p className="text-right text-[13px] text-[#c6c6cd]">
          Tue, 10:00
          <br />
          <span className="text-[#9a9aa3]">Video call</span>
        </p>
      </div>
    </div>
  );
}

export function AuthShell({ eyebrow, headline, copy, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-wrap bg-white">
      {/* Dark brand panel */}
      <section className="relative hidden flex-[1_1_520px] flex-col justify-between gap-12 overflow-hidden bg-ink px-14 py-12 text-white lg:flex">
        <Link href="/" className="inline-flex w-fit">
          <img src="/brand/securemax-logo-white.svg" alt="SecureMax" width={184} height={36} className="h-auto w-[184px]" />
        </Link>

        <div className="flex max-w-[520px] flex-col gap-5">
          <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-primary-400">{eyebrow}</p>
          <h1 className="text-[44px] font-semibold leading-[1.04] tracking-tightest xl:text-[52px]">{headline}</h1>
          <p className="text-[17px] leading-relaxed text-[#c6c6cd]">{copy}</p>
        </div>

        <SampleApplicationCard />
      </section>

      {/* Form */}
      <section className="flex flex-[1_1_480px] items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 flex justify-center lg:hidden">
            <Link href="/">
              <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[170px]" />
            </Link>
          </div>
          {children}
        </div>
      </section>
    </div>
  );
}

// Google and Microsoft sign-in buttons, shared by sign-in and sign-up
export function OAuthButtons({ returnUrl }: { returnUrl: string | null }) {
  const suffix = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : "";
  return (
    <div className="grid grid-cols-2 gap-3">
      <a href={`/api/portal/auth/oauth/google${suffix}`} className="btn-secondary">
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Google
      </a>
      <a href={`/api/portal/auth/oauth/microsoft${suffix}`} className="btn-secondary">
        <svg className="h-[18px] w-[18px]" viewBox="0 0 21 21" aria-hidden="true">
          <rect x="1" y="1" width="9" height="9" fill="#F25022" />
          <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
          <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
          <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
        Microsoft
      </a>
    </div>
  );
}

export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-[#6b6b74]">
      <div className="h-px flex-1 bg-line" />
      {label}
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}

// Icon tile + heading used by the end states (bad link, done)
export function AuthStatus({
  tone,
  title,
  body,
  children,
}: {
  tone: "done" | "problem" | "working";
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <div
        className={
          tone === "done"
            ? "grid h-11 w-11 place-items-center rounded-xl bg-ink text-white"
            : tone === "working"
            ? "grid h-11 w-11 place-items-center rounded-xl bg-black/[0.04] text-ink-muted"
            : "grid h-11 w-11 place-items-center rounded-xl bg-primary/[0.08] text-primary"
        }
      >
        {tone === "done" ? (
          <Check className="h-5 w-5" />
        ) : tone === "working" ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <AlertCircle className="h-5 w-5" />
        )}
      </div>
      <h2 className="mt-5 text-[28px] font-semibold tracking-[-0.03em] text-ink">{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{body}</p>
      {children && <div className="mt-8">{children}</div>}
    </div>
  );
}
