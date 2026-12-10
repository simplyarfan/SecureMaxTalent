import type { Config } from "tailwindcss";

/**
 * SecureMax brand preset, shared by the HR dashboard and the careers site.
 * Values mirror the company website's design tokens (securemaxtech.com, src/styles/tokens.css),
 * so both apps look like part of the same site.
 */

// Tinted neutrals from the company site (n-50 … n-900); 300/500/700/950 are filled in between.
const neutral = {
  50: "#f4f4f6",
  100: "#efeff1",
  200: "#e2e2e6",
  300: "#c6c6cd",
  400: "#9a9aa3",
  500: "#6b6b74",
  600: "#5c5c66",
  700: "#3a3a42",
  800: "#1f1f24",
  900: "#0b0b0f",
  950: "#050507",
};

// SecureMax red. 600 is the brand red (--sm-red), 700 is the text red, 800 the deep red.
const red = {
  DEFAULT: "#e31b23",
  hover: "#c8161d",
  active: "#a3161f",
  light: "#fdecec",
  50: "#fef6f6",
  100: "#fdecec",
  200: "#fad0d2",
  300: "#f4a3a7",
  400: "#ec5d63",
  500: "#e8343b",
  600: "#e31b23",
  700: "#c8161d",
  800: "#a3161f",
  900: "#7a1118",
};

const preset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        // Existing class names keep working, now on brand values
        slate: neutral,
        gray: neutral,
        primary: red,
        ink: { DEFAULT: neutral[900], muted: neutral[600], soft: neutral[500] },
        line: neutral[200],
        surface: neutral[50],
        charcoal: neutral[900],
        "deep-indigo": neutral[800],
        "brand-orange": "#e4573a",
        "success-green": "#10B981",
        "alert-amber": "#F59E0B",
        "error-red": "#EF4444",
        // LinkedIn's own brand blue, only for the LinkedIn profile button
        linkedin: { DEFAULT: "#0A66C2", hover: "#004182" },
      },
      fontFamily: {
        sans: ["'Inter Variable'", "Inter", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
        // Labels and counts use Inter with even-width numbers instead of a monospace font.
        mono: ["'Inter Variable'", "Inter", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
      },
      fontSize: {
        display: ["56px", { lineHeight: "1.04", letterSpacing: "-0.035em", fontWeight: "600" }],
        h1: ["32px", { lineHeight: "1.1", letterSpacing: "-0.03em", fontWeight: "600" }],
        h2: ["24px", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "600" }],
        h3: ["18px", { lineHeight: "1.35", letterSpacing: "-0.01em", fontWeight: "600" }],
        "body-lg": ["18px", { lineHeight: "1.6", letterSpacing: "0em", fontWeight: "400" }],
        body: ["16px", { lineHeight: "1.6", letterSpacing: "0em", fontWeight: "400" }],
        small: ["14px", { lineHeight: "1.5", letterSpacing: "0em", fontWeight: "400" }],
        tiny: ["12px", { lineHeight: "1.4", letterSpacing: "0.01em", fontWeight: "500" }],
        eyebrow: ["13px", { lineHeight: "1.4", letterSpacing: "0", fontWeight: "500" }],
      },
      letterSpacing: {
        tightest: "-0.035em",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        "2xl": "48px",
        "3xl": "64px",
        "4xl": "96px",
      },
      borderRadius: {
        DEFAULT: "8px",
        "2xl": "20px",
        "3xl": "28px",
      },
      boxShadow: {
        subtle: "0 1px 2px rgb(0 0 0 / .05), 0 4px 16px rgb(0 0 0 / .04)",
        card: "0 1px 2px rgb(0 0 0 / .05), 0 12px 32px rgb(0 0 0 / .07)",
        modal: "0 24px 64px -12px rgb(0 0 0 / .25)",
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #9c141d 0%, #c41e26 45%, #e4573a 100%)",
        "grid-faint":
          "linear-gradient(to right, rgb(11 11 15 / .045) 1px, transparent 1px), linear-gradient(to bottom, rgb(11 11 15 / .045) 1px, transparent 1px)",
      },
      transitionTimingFunction: {
        brand: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      },
      animation: {
        "spin-slow": "spin 600ms linear infinite",
        shimmer: "shimmer 1.5s infinite",
        "slide-in": "slideIn 200ms ease",
        rise: "rise 620ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
        slideIn: {
          from: { transform: "translateX(100%)", opacity: "0" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        rise: {
          from: { opacity: "0", transform: "translateY(16px)" },
          to: { opacity: "1", transform: "none" },
        },
      },
      maxWidth: {
        content: "1320px",
        reading: "680px",
      },
    },
  },
};

export default preset;
