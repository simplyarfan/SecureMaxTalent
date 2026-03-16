import { defineConfig } from "tsup";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/errors/index.ts",
    "src/logger/index.ts",
    "src/security/index.ts",
    "src/validation/index.ts",
    "src/db/index.ts",
    "src/cache/index.ts",
    "src/rate-limit/index.ts",
    "src/storage/index.ts",
    "src/parsers/index.ts",
    "src/email/index.ts",
    "src/oauth/index.ts",
  ],
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  // Externalize pdfjs-dist to avoid bundling issues with Next.js webpack.
  // pdfjs-dist uses Object.defineProperty internally during module init,
  // which breaks when tsup bundles it and Next.js re-processes the bundle.
  external: ["pdfjs-dist", "pdfjs-dist/legacy/build/pdf.mjs"],
});
