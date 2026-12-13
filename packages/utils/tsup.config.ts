import { defineConfig } from "tsup";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/db/index.ts",
    "src/cache/index.ts",
    "src/rate-limit/index.ts",
    "src/storage/index.ts",
    "src/email/index.ts",
    "src/email/layout.ts",
    "src/oauth/index.ts",
  ],
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
});
