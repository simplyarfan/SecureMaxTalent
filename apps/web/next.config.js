const path = require("path");

// Values pasted into a hosting dashboard can carry a trailing line break.
// Trim them before the build inlines NEXT_PUBLIC_* values into the bundle.
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === "string" && value !== value.trim()) {
    process.env[key] = value.trim();
  }
}
const isProduction = process.env.NODE_ENV === "production";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Expose build ID to client so SWR localStorage cache auto-clears on new deploys
  generateBuildId: async () => {
    // Vercel sets VERCEL_GIT_COMMIT_SHA; fallback to timestamp
    return process.env.VERCEL_GIT_COMMIT_SHA || `build-${Date.now()}`;
  },
  env: {
    NEXT_PUBLIC_BUILD_ID:
      process.env.VERCEL_GIT_COMMIT_SHA || `build-${Date.now()}`,
  },

  reactStrictMode: true,
  transpilePackages: ["@apex-talent/database"],

  // Enable standalone output for Docker
  output: "standalone",

  // Fix workspace root detection warning
  outputFileTracingRoot: path.join(__dirname, "../../"),

  // Enable response compression
  compress: true,

  // Optimize production builds
  poweredByHeader: false,

  images: {
    // Use remotePatterns for better security (domains is deprecated)
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
      {
        protocol: "https",
        hostname: "**.supabase.in",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "http",
        hostname: "localhost",
      },
    ],
    // Enable modern image formats
    formats: ["image/avif", "image/webp"],
    // Optimize image loading
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    // Minimize image processing time
    minimumCacheTTL: 60 * 60 * 24, // 24 hours
  },

  // Prevent webpack from bundling native Node.js modules (Neon WebSocket adapter)
  serverExternalPackages: ["ws", "bufferutil", "utf-8-validate", "@neondatabase/serverless"],

  // Enable experimental features for performance
  experimental: {
    // Optimize package imports
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
    ],
  },

  // Add security and caching headers
  async headers() {
    const contentSecurityPolicy = isProduction
      ? "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https:; frame-src 'self' blob:; frame-ancestors 'none';"
      : "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https: ws: wss:; frame-src 'self' blob:; frame-ancestors 'none';";

    return [
      {
        // Private API routes - no caching
        source: "/api/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, must-revalidate",
          },
        ],
      },
      {
        // Public careers API - aggressive caching
        source: "/api/careers/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=300, stale-while-revalidate=600",
          },
        ],
      },
      {
        // Public careers pages - CDN caching
        source: "/careers/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=60, stale-while-revalidate=300",
          },
        ],
      },
      {
        // Security headers for all paths EXCEPT /api/files (which needs SAMEORIGIN for iframe viewing)
        // Using regex negative lookahead to exclude /api/files paths
        source: "/((?!api/files).*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      ...(isProduction
        ? [
            {
              // Cache static assets
              source: "/_next/static/:path*",
              headers: [
                {
                  key: "Cache-Control",
                  value: "public, max-age=31536000, immutable",
                },
              ],
            },
          ]
        : []),
    ];
  },
};

module.exports = nextConfig;
