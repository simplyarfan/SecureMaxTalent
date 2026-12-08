import { CalendarCheck, FolderOpen, Users } from "lucide-react";

const FEATURES = [
  { icon: Users, text: "Every candidate and CV in one place" },
  { icon: FolderOpen, text: "Track each application from new to hired" },
  { icon: CalendarCheck, text: "Book Teams interviews straight into Outlook" },
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel, styled like the red hero on the company site */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:w-1/2 xl:p-16">
        <div
          className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_top_left,#000_30%,transparent_75%)]"
          aria-hidden
        />
        <div className="absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" aria-hidden />

        <div className="relative">
          <span className="inline-flex rounded-full bg-white px-[18px] py-[9px] shadow-[0_6px_24px_rgb(0_0_0/0.12)]">
            <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[150px]" />
          </span>
        </div>

        <div className="relative max-w-lg">
          <p className="mb-5 font-mono text-eyebrow text-white/75">SecureMax Talent</p>
          <h1 className="text-[44px] font-semibold leading-[1.04] tracking-tightest xl:text-[52px]">
            Hire the people who build what&apos;s next.
          </h1>
          <ul className="mt-10 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-white/10 backdrop-blur">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[13px] text-white/60">
          &copy; {new Date().getFullYear()} SecureMax. All rights reserved.
        </p>
      </div>

      {/* Form */}
      <div className="flex w-full items-center justify-center p-8 lg:w-1/2">
        <div className="w-full max-w-md">
          <div className="mb-10 flex justify-center lg:hidden">
            <img src="/brand/securemax-logo.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[170px]" />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
