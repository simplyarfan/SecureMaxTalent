// Links to the company website, so the careers site reads as part of securemaxtech.com.
export const COMPANY_SITE_URL = (
  process.env.NEXT_PUBLIC_COMPANY_SITE_URL || "https://www.securemaxtech.com"
).replace(/\/$/, "");

export const companyLinks = {
  home: `${COMPANY_SITE_URL}/`,
  about: `${COMPANY_SITE_URL}/who-we-are/`,
  life: `${COMPANY_SITE_URL}/life-atsecuremax/`,
  services: `${COMPANY_SITE_URL}/services/`,
  contact: `${COMPANY_SITE_URL}/contact-us/`,
  linkedin: "https://www.linkedin.com/company/securemax",
  x: "https://twitter.com/SecureMax_KSA",
};

// The staff (HR) app. Its sign-in is separate from the candidate portal.
export const STAFF_APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
