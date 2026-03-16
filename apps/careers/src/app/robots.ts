import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/jobs/"],
        disallow: ["/portal/", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
