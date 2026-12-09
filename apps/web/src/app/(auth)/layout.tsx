// Stage columns for the small pipeline illustration on the sign-in panel
const STAGES: { label: string; blocks: { h: number; accent?: boolean; dashed?: boolean }[] }[] = [
  { label: "NEW", blocks: [{ h: 72 }, { h: 40 }, { h: 40 }] },
  { label: "SCREEN", blocks: [{ h: 56 }, { h: 56 }] },
  { label: "INTERVIEW", blocks: [{ h: 64, accent: true }, { h: 40 }] },
  { label: "OFFER", blocks: [{ h: 48 }] },
  { label: "HIRED", blocks: [{ h: 40, dashed: true }] },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-wrap bg-white">
      {/* Dark brand panel */}
      <section className="relative hidden flex-[1_1_520px] flex-col justify-between gap-12 overflow-hidden bg-ink px-14 py-12 text-white lg:flex">
        <div className="flex items-center gap-3.5">
          <img src="/brand/securemax-logo-white.svg" alt="SecureMax" width={184} height={36} className="h-auto w-[184px]" />
          <span className="border-l border-[#3a3a42] pl-3.5 font-mono text-[12px] uppercase tracking-[0.1em] text-[#9a9aa3]">
            Talent
          </span>
        </div>

        <div className="flex max-w-[520px] flex-col gap-5">
          <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-primary-400">Hiring workspace</p>
          <h1 className="text-[44px] font-semibold leading-[1.04] tracking-tightest xl:text-[52px]">
            Every candidate, every stage, in one place.
          </h1>
          <p className="text-[17px] leading-relaxed text-[#c6c6cd]">
            Post roles, move people through your pipeline, and keep talent pools warm for the next opening.
          </p>
        </div>

        <div className="grid max-w-[560px] grid-cols-5 gap-2" aria-hidden="true">
          {STAGES.map((stage) => (
            <div key={stage.label} className="flex flex-col gap-1.5">
              <span className="font-mono text-[11px] text-[#9a9aa3]">{stage.label}</span>
              {stage.blocks.map((block, i) => (
                <div
                  key={i}
                  style={{ height: block.h }}
                  className={
                    block.accent
                      ? "rounded-md bg-primary"
                      : block.dashed
                        ? "rounded-md border border-dashed border-[#3a3a42]"
                        : "rounded-md bg-[#1f1f24]"
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Form */}
      <section className="flex flex-[1_1_480px] items-center justify-center px-6 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-10 flex justify-center lg:hidden">
            <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[170px]" />
          </div>
          {children}
        </div>
      </section>
    </div>
  );
}
