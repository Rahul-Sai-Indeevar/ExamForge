import type { MetadataRoute } from "next";

const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/discover", "/leaderboard", "/t/", "/privacy", "/terms", "/content-policy"],
        disallow: [
          "/dashboard",
          "/attempts",
          "/api",
          "/login",
          "/signup",
          "/forgot-password",
          "/reset-password",
          "/auth",
        ],
      },
    ],
    sitemap: `${appUrl}/sitemap.xml`,
    host: appUrl,
  };
}
