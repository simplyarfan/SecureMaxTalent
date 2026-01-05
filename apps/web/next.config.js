const path = require("path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@apex-talent/ui", "@apex-talent/database"],

  // Enable standalone output for Docker
  output: "standalone",

  // Fix workspace root detection warning
  outputFileTracingRoot: path.join(__dirname, "../../"),

  // Configure webpack for react-pdf
  webpack: (config) => {
    // Handle canvas dependency for react-pdf
    config.resolve.alias.canvas = false;
    return config;
  },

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

  // Enable experimental features for performance
  experimental: {
    // Optimize package imports
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "recharts",
      "@tanstack/react-query",
    ],
  },

  async rewrites() {
    return {
      // fallback rewrites - only if no Next.js API route matches
      fallback: [
        {
          source: "/api/v1/:path*",
          destination: "http://localhost:8001/api/v1/:path*",
        },
      ],
    };
  },

  // Add security and caching headers
  async headers() {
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
        ],
      },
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
    ];
  },
};

module.exports = nextConfig;
