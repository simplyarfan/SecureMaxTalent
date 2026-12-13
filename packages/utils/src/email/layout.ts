/**
 * One look for every SecureMax email.
 *
 * Every email, from the sign-in code to an offer letter, is built from the
 * pieces in this file, so fonts, colours, spacing and buttons are the same
 * everywhere. Nothing here sends mail or touches Node APIs, so the Talent app
 * can also use it in the browser to preview a letter before it goes out.
 *
 * Email clients ignore most CSS, so every style is inline and layout uses
 * tables. Inter loads where the client allows web fonts (Apple Mail, iOS);
 * elsewhere the system sans-serif takes over.
 */

export const EMAIL_FONT =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const EMAIL_COLORS = {
  ink: "#0b0b0f",
  text: "#33333b",
  muted: "#6b6b75",
  faint: "#9a9aa3",
  line: "#e6e6ea",
  surface: "#f6f6f8",
  page: "#f2f2f4",
  brand: "#e31b23",
  brandDark: "#c8161d",
} as const;

const C = EMAIL_COLORS;

const TONES = {
  info: { bar: "#2563eb", bg: "#f3f6fe", text: "#1e3a8a" },
  success: { bar: "#16a34a", bg: "#f1faf4", text: "#14532d" },
  warning: { bar: "#d97706", bg: "#fdf8ef", text: "#78350f" },
  error: { bar: "#dc2626", bg: "#fdf3f3", text: "#7f1d1d" },
  neutral: { bar: C.line, bg: C.surface, text: C.text },
} as const;

export type EmailTone = keyof typeof TONES;

const COMPANY = {
  website: "https://securemaxtech.com/",
  websiteLabel: "securemaxtech.com",
  linkedin: "https://www.linkedin.com/company/securemax",
  phone: "+966112299801",
  phoneLabel: "+966 11 229 9801",
  city: "Riyadh, Saudi Arabia",
};

/** Escape a value before it goes into email HTML. Names and messages are typed by people. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ============================================
// Building blocks (all take HTML that is already escaped)
// ============================================

/** The email's title, once at the top of the card. */
export function emailHeading(html: string): string {
  return `<h1 style="margin: 0 0 16px 0; font-family: ${EMAIL_FONT}; font-size: 24px; line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; color: ${C.ink};">${html}</h1>`;
}

/** A smaller heading inside the email, such as "What happens next". */
export function emailSubheading(html: string): string {
  return `<h2 style="margin: 28px 0 10px 0; font-family: ${EMAIL_FONT}; font-size: 15px; line-height: 1.4; font-weight: 600; color: ${C.ink};">${html}</h2>`;
}

/** A body paragraph. `muted` for side notes, `small` for fine print. */
export function emailText(html: string, opts: { muted?: boolean; small?: boolean; last?: boolean } = {}): string {
  const size = opts.small ? 13 : 15;
  const color = opts.muted || opts.small ? C.muted : C.text;
  return `<p style="margin: 0 0 ${opts.last ? 0 : 16}px 0; font-family: ${EMAIL_FONT}; font-size: ${size}px; line-height: 1.65; color: ${color};">${html}</p>`;
}

/** A bullet list. */
export function emailList(items: string[]): string {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td width="18" valign="top" style="padding: 0 0 8px 0; font-family: ${EMAIL_FONT}; font-size: 15px; line-height: 1.65; color: ${C.brand};">&bull;</td>
        <td valign="top" style="padding: 0 0 8px 0; font-family: ${EMAIL_FONT}; font-size: 15px; line-height: 1.65; color: ${C.text};">${item}</td>
      </tr>`
    )
    .join("");
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 16px 0;">${rows}</table>`;
}

/** Numbered steps, for "what happens next". */
export function emailSteps(steps: { title: string; text: string }[]): string {
  const rows = steps
    .map(
      (step, i) => `
      <tr>
        <td width="40" valign="top" style="padding: 0 0 16px 0;">
          <div style="width: 26px; height: 26px; border-radius: 13px; background-color: ${i === 0 ? C.ink : C.surface}; border: 1px solid ${i === 0 ? C.ink : C.line}; color: ${i === 0 ? "#ffffff" : C.muted}; font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; line-height: 26px; text-align: center;">${i + 1}</div>
        </td>
        <td valign="top" style="padding: 2px 0 16px 0; font-family: ${EMAIL_FONT};">
          <p style="margin: 0; font-size: 14.5px; font-weight: 600; line-height: 1.4; color: ${C.ink};">${step.title}</p>
          <p style="margin: 2px 0 0 0; font-size: 14px; line-height: 1.55; color: ${C.muted};">${step.text}</p>
        </td>
      </tr>`
    )
    .join("");
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 4px 0 8px 0;">${rows}</table>`;
}

/** The main call to action. Drawn with a table so it looks the same in Outlook. */
export function emailButton(label: string, url: string, opts: { variant?: "primary" | "secondary"; align?: "left" | "center" } = {}): string {
  const primary = opts.variant !== "secondary";
  const bg = primary ? C.ink : "#ffffff";
  const fg = primary ? "#ffffff" : C.ink;
  const border = primary ? C.ink : "#d4d4da";
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" ${opts.align === "center" ? 'align="center"' : ""} style="margin: 8px 0 24px 0;">
      <tr>
        <td style="border-radius: 10px; background-color: ${bg}; border: 1px solid ${border};">
          <a href="${url}" target="_blank" style="display: inline-block; padding: 13px 24px; font-family: ${EMAIL_FONT}; font-size: 15px; font-weight: 600; line-height: 1; color: ${fg}; text-decoration: none; border-radius: 10px;">${label}</a>
        </td>
      </tr>
    </table>`;
}

/** Small outlined links in a row, such as "add to calendar". */
export function emailLinkRow(links: { label: string; url: string }[]): string {
  const cells = links
    .map(
      (l) => `
        <td style="padding: 0 8px 8px 0;">
          <a href="${l.url}" target="_blank" style="display: inline-block; padding: 8px 14px; border: 1px solid #d4d4da; border-radius: 8px; font-family: ${EMAIL_FONT}; font-size: 13px; font-weight: 500; color: ${C.ink}; text-decoration: none;">${l.label}</a>
        </td>`
    )
    .join("");
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>${cells}</tr></table>`;
}

/** A one-time code, large and easy to read and copy. */
export function emailCode(code: string): string {
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 8px 0 24px 0;">
      <tr>
        <td align="center" style="padding: 22px 16px; background-color: ${C.surface}; border: 1px solid ${C.line}; border-radius: 14px;">
          <span style="font-family: ${EMAIL_FONT}; font-size: 36px; line-height: 1; font-weight: 600; letter-spacing: 0.22em; color: ${C.ink}; font-variant-numeric: tabular-nums; font-feature-settings: 'tnum';">${code}</span>
        </td>
      </tr>
    </table>`;
}

/** Label and value rows in a soft panel, for interview or offer details. */
export function emailDetails(
  rows: [label: string, value: string | null | undefined][],
  opts: { title?: string; badge?: { label: string; tone: EmailTone }; footer?: string; struck?: boolean } = {}
): string {
  const body = rows
    .filter((r): r is [string, string] => !!r[1])
    .map(
      ([label, value], i) => `
      <tr>
        <td width="120" valign="top" style="padding: ${i === 0 ? 0 : 10}px 12px 0 0; font-family: ${EMAIL_FONT}; font-size: 13.5px; line-height: 1.5; color: ${C.muted};">${label}</td>
        <td valign="top" style="padding: ${i === 0 ? 0 : 10}px 0 0 0; font-family: ${EMAIL_FONT}; font-size: 14.5px; line-height: 1.5; font-weight: 500; color: ${C.ink};${opts.struck ? " text-decoration: line-through;" : ""}">${value}</td>
      </tr>`
    )
    .join("");
  const badge = opts.badge
    ? `<span style="display: inline-block; margin: 0 0 14px 0; padding: 4px 10px; border-radius: 999px; background-color: ${TONES[opts.badge.tone].bg}; color: ${TONES[opts.badge.tone].text}; font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; letter-spacing: 0.02em;">${opts.badge.label}</span>`
    : "";
  const title = opts.title
    ? `<p style="margin: 0 0 14px 0; font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${C.faint};">${opts.title}</p>`
    : "";
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 8px 0 24px 0; background-color: ${C.surface}; border: 1px solid ${C.line}; border-radius: 14px;">
      <tr>
        <td style="padding: 20px 22px;">
          ${badge}${title}
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">${body}</table>
          ${opts.footer ?? ""}
        </td>
      </tr>
    </table>`;
}

/** A short note with a coloured edge: a reason, a warning or good news. */
export function emailNotice(html: string, tone: EmailTone = "neutral"): string {
  const t = TONES[tone];
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 8px 0 24px 0;">
      <tr>
        <td width="3" style="background-color: ${t.bar}; border-radius: 3px 0 0 3px;"></td>
        <td style="padding: 14px 18px; background-color: ${t.bg}; border-radius: 0 10px 10px 0; font-family: ${EMAIL_FONT}; font-size: 14px; line-height: 1.6; color: ${t.text};">${html}</td>
      </tr>
    </table>`;
}

/** For people whose client won't open the button. */
export function emailLinkFallback(url: string): string {
  return emailText(
    `If the button doesn't work, paste this link into your browser:<br><a href="${url}" style="color: ${C.muted}; text-decoration: underline; word-break: break-all;">${url}</a>`,
    { small: true }
  );
}

/** A thin rule between sections. */
export function emailDivider(): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 8px 0 24px 0;"><tr><td style="border-top: 1px solid ${C.line}; font-size: 0; line-height: 0;">&nbsp;</td></tr></table>`;
}

/** "Best regards, name, title" at the end of a letter. */
export function emailSignature(name = "The SecureMax Team", title = "Talent Acquisition", signOff = "Best regards,"): string {
  return `
    <p style="margin: 28px 0 0 0; font-family: ${EMAIL_FONT}; font-size: 15px; line-height: 1.6; color: ${C.text};">
      ${signOff}<br>
      <strong style="font-weight: 600; color: ${C.ink};">${name}</strong>${title ? `<br><span style="color: ${C.muted}; font-size: 13px;">${title}</span>` : ""}
    </p>`;
}

// ============================================
// The frame around every email
// ============================================

const DEFAULT_LOGO_URL =
  process.env.EMAIL_LOGO_URL ||
  (process.env.NEXT_PUBLIC_CAREERS_URL
    ? `${process.env.NEXT_PUBLIC_CAREERS_URL.replace(/\/$/, "")}/brand/securemax-logo.png`
    : "https://securemaxtech.com/wp-content/uploads/2024/04/logo.png");

export interface EmailLayoutOptions {
  /** The <title>, also used by some clients in previews */
  title: string;
  /** The grey line inbox lists show after the subject */
  preheader?: string;
  /** Who it's for: decides the small label beside the logo */
  audience?: "candidate" | "team";
  companyName?: string;
  logoUrl?: string;
  /** Why they got this email; shown small under the card */
  footerNote?: string;
}

/** Wraps content in the SecureMax frame: logo, white card, contact footer. */
export function renderEmail(content: string, opts: EmailLayoutOptions): string {
  const company = opts.companyName || "SecureMax";
  const label = opts.audience === "team" ? "Talent" : "Careers";
  const logo = opts.logoUrl || DEFAULT_LOGO_URL;
  const note =
    opts.footerNote ||
    (opts.audience === "team" ? `You're receiving this because you're part of ${company} Talent.` : `You're receiving this because of your activity on ${company} Careers.`);
  const preheader = opts.preheader
    ? `<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: ${C.page};">${opts.preheader}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>`
    : "";
  const footerLink = `color: ${C.muted}; text-decoration: none;`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${opts.title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
    a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
    @media (max-width: 620px) {
      .sm-card { padding: 28px 22px !important; }
      .sm-outer { padding: 24px 10px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: ${C.page}; font-family: ${EMAIL_FONT};">
  ${preheader}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: ${C.page};">
    <tr>
      <td align="center" class="sm-outer" style="padding: 40px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 580px;">
          <tr>
            <td style="padding: 0 4px 20px 4px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="middle"><img src="${logo}" alt="${company}" width="132" style="display: block; width: 132px; height: auto; border: 0;"></td>
                  <td valign="middle" align="right" style="font-family: ${EMAIL_FONT}; font-size: 13px; font-weight: 500; color: ${C.muted};">${label}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="sm-card" style="padding: 40px 40px 36px 40px; background-color: #ffffff; border: 1px solid ${C.line}; border-radius: 18px; border-top: 3px solid ${C.brand};">
              ${content}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 28px 16px 0 16px; font-family: ${EMAIL_FONT};">
              <p style="margin: 0 0 6px 0; font-size: 13px; line-height: 1.6; color: ${C.muted};">
                <span style="font-weight: 600; color: ${C.text};">${company}</span> &middot; ${COMPANY.city}
              </p>
              <p style="margin: 0 0 16px 0; font-size: 13px; line-height: 1.6; color: ${C.muted};">
                <a href="${COMPANY.website}" style="${footerLink}">${COMPANY.websiteLabel}</a>
                &nbsp;&middot;&nbsp;
                <a href="${COMPANY.linkedin}" style="${footerLink}">LinkedIn</a>
                &nbsp;&middot;&nbsp;
                <a href="tel:${COMPANY.phone}" style="${footerLink}">${COMPANY.phoneLabel}</a>
              </p>
              <p style="margin: 0; font-size: 12px; line-height: 1.6; color: ${C.faint};">
                ${note}<br>&copy; ${new Date().getFullYear()} ${company}. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * A readable plain-text version of an email, for clients that don't show HTML
 * and for spam filters that compare the two.
 */
export function emailToText(html: string): string {
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<div style="display: none[^>]*>[\s\S]*?<\/div>/i, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, label: string) => {
      const text = label.replace(/<[^>]*>/g, "").trim();
      return text && text !== href && !href.startsWith("tel:") ? `${text} (${href})` : text || href;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h1|h2|tr|table|div)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&bull;/g, "•")
    .replace(/&copy;/g, "©")
    .replace(/&#8203;/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
