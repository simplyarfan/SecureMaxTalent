import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { companyLinks, STAFF_APP_URL } from "@/lib/site";

/** Dark footer, as on the company website. */
export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-gray-900 text-[#a4a4ae]">
      <div className="mx-auto max-w-content px-5 pt-16 sm:px-8 lg:px-12 lg:pt-24">
        <div className="grid gap-12 pb-12 lg:grid-cols-3">
          <div>
            <img src="/brand/securemax-logo-white.svg" alt="SecureMax" width={170} height={33} className="h-auto w-[170px]" loading="lazy" />
            <p className="mb-6 mt-5 max-w-[30ch] text-[17px] leading-relaxed text-[#d6d6dc]">
              Built on experience. IT services and consultancy in the Kingdom since 2010.
            </p>
            <Link href="/#roles" className="btn-accent">
              See open roles <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-2">
            <div>
              <p className="mb-4 text-sm font-semibold text-white">Careers</p>
              <ul className="space-y-2.5 text-sm">
                <li><Link href="/#roles" className="transition-colors hover:text-white">Open roles</Link></li>
                <li><Link href="/portal/login" className="transition-colors hover:text-white">Candidate sign in</Link></li>
                <li><Link href="/portal/register" className="transition-colors hover:text-white">Create an account</Link></li>
              </ul>
            </div>
            <div>
              <p className="mb-4 text-sm font-semibold text-white">Company</p>
              <ul className="space-y-2.5 text-sm">
                <li><a href={companyLinks.about} className="transition-colors hover:text-white">Who we are</a></li>
                <li><a href={companyLinks.life} className="transition-colors hover:text-white">Life at SecureMax</a></li>
                <li><a href={companyLinks.services} className="transition-colors hover:text-white">Services</a></li>
              </ul>
            </div>
            <div>
              <p className="mb-4 text-sm font-semibold text-white">Get in touch</p>
              <ul className="space-y-2.5 text-sm">
                <li><a href={companyLinks.contact} className="transition-colors hover:text-white">Contact us</a></li>
                <li><a href={companyLinks.home} className="transition-colors hover:text-white">securemaxtech.com</a></li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#23232b] py-6 text-[13px]">
          <p>&copy; {year} SecureMax. All rights reserved.</p>
          <ul className="flex gap-5">
            <li><Link href="/legal/privacy" className="transition-colors hover:text-white">Privacy policy</Link></li>
            <li><Link href="/legal/terms" className="transition-colors hover:text-white">Terms of use</Link></li>
            {STAFF_APP_URL && (
              <li><a href={`${STAFF_APP_URL}/login`} className="transition-colors hover:text-white">Staff sign in</a></li>
            )}
          </ul>
          <div className="flex gap-2">
            <a
              href={companyLinks.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SecureMax on LinkedIn"
              className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(255,255,255,0.06)] transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.064 2.064 0 1 1 0-4.128 2.064 2.064 0 0 1 0 4.128zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
            </a>
            <a
              href={companyLinks.x}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SecureMax on X"
              className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(255,255,255,0.06)] transition-colors hover:bg-white/[0.12] hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" /></svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
