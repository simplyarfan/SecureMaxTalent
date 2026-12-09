import type { Config } from "tailwindcss";
import brandPreset from "../../packages/ui/tailwind-preset";

// Brand tokens live in the shared preset so the HR dashboard and careers site stay in step.
const config: Config = {
  presets: [brandPreset as Config],
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  plugins: [],
};

export default config;
