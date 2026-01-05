import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary Colors
        "deep-indigo": "#1E293B",
        charcoal: "#0F172A",

        // Brand Primary - SecureMax Red
        primary: {
          DEFAULT: "#DC2626",
          hover: "#B91C1C",
          active: "#991B1B",
          light: "#FEE2E2",
          50: "#FEF2F2",
          100: "#FEE2E2",
          500: "#EF4444",
          600: "#DC2626",
          700: "#B91C1C",
          800: "#991B1B",
        },

        // Accent Colors
        "accent-blue": "#3B82F6",
        "accent-blue-hover": "#2563EB",
        "accent-blue-active": "#1D4ED8",
        "success-green": "#10B981",
        "alert-amber": "#F59E0B",
        "error-red": "#EF4444",

        // Neutral Scale (Slate)
        slate: {
          50: "#F8FAFC",
          100: "#F1F5F9",
          200: "#E2E8F0",
          300: "#CBD5E1",
          400: "#94A3B8",
          500: "#64748B",
          600: "#475569",
          700: "#334155",
          800: "#1E293B",
          900: "#0F172A",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      fontSize: {
        display: ["48px", { lineHeight: "1.1", letterSpacing: "-0.02em", fontWeight: "700" }],
        h1: ["32px", { lineHeight: "1.2", letterSpacing: "-0.01em", fontWeight: "600" }],
        h2: ["24px", { lineHeight: "1.3", letterSpacing: "0em", fontWeight: "600" }],
        h3: ["18px", { lineHeight: "1.4", letterSpacing: "0em", fontWeight: "600" }],
        "body-lg": ["18px", { lineHeight: "1.6", letterSpacing: "0em", fontWeight: "400" }],
        body: ["16px", { lineHeight: "1.6", letterSpacing: "0em", fontWeight: "400" }],
        small: ["14px", { lineHeight: "1.5", letterSpacing: "0em", fontWeight: "400" }],
        tiny: ["12px", { lineHeight: "1.4", letterSpacing: "0.01em", fontWeight: "500" }],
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
      },
      boxShadow: {
        subtle: "0 1px 3px rgba(0, 0, 0, 0.08)",
        card: "0 4px 12px rgba(0, 0, 0, 0.12)",
        modal: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
      },
      animation: {
        "spin-slow": "spin 600ms linear infinite",
        shimmer: "shimmer 1.5s infinite",
        "slide-in": "slideIn 200ms ease",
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
      },
      maxWidth: {
        content: "1440px",
        reading: "640px",
      },
    },
  },
  plugins: [],
};

export default config;
