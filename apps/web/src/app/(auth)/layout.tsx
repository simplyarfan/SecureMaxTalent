import Image from "next/image";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex">
      {/* Left side - Branding with Image */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary via-[#c45a4a] to-[#8b3a2f] p-12 flex-col justify-between relative overflow-hidden">
        {/* Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="white" strokeWidth="0.5"/>
              </pattern>
            </defs>
            <rect width="100" height="100" fill="url(#grid)" />
          </svg>
        </div>

        {/* Decorative circles */}
        <div className="absolute -top-20 -right-20 w-80 h-80 bg-white rounded-full opacity-10 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 w-96 h-96 bg-white rounded-full opacity-10 blur-3xl" />

        {/* Logo - Top */}
        <div className="relative z-10 flex justify-center mt-8">
          <div className="bg-white rounded-2xl p-4 shadow-lg">
            <Image
              src="/SM_Logo.png"
              alt="SecureMax Logo"
              width={140}
              height={45}
              className="h-10 w-auto"
              priority
            />
          </div>
        </div>

        {/* Content section - Center */}
        <div className="relative z-10 text-white space-y-8">
            <div>
              <h1 className="text-4xl font-bold mb-4 leading-tight">
                Streamline Your<br />Hiring Process
              </h1>
              <p className="text-xl text-white/80 leading-relaxed">
                SecureMax ATS helps you find, track, and hire the best talent efficiently with powerful tools and intelligent automation.
              </p>
            </div>

            {/* Feature highlights */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <span className="text-white/90">Manage candidates seamlessly</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                </div>
                <span className="text-white/90">Track applications in real-time</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <span className="text-white/90">Schedule interviews effortlessly</span>
              </div>
            </div>
        </div>

        {/* Footer - Bottom */}
        <div className="relative z-10 text-white/60 text-sm text-center">
          &copy; {new Date().getFullYear()} SecureMax. All rights reserved.
        </div>
      </div>

      {/* Right side - Auth Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-gray-50">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden mb-8 flex justify-center">
            <Image
              src="/SM_Logo.png"
              alt="SecureMax Logo"
              width={150}
              height={50}
              className="h-12 w-auto"
              priority
            />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
