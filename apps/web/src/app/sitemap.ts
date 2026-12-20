import type { MetadataRoute } from "next";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { getDb, tests } from "@examforge/db";

const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: appUrl,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${appUrl}/discover`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${appUrl}/leaderboard`,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${appUrl}/privacy`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${appUrl}/terms`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${appUrl}/content-policy`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  try {
    const db = getDb();
    const publicTests = await db
      .select({
        slug: tests.slug,
        updatedAt: tests.updatedAt,
      })
      .from(tests)
      .where(
        and(
          eq(tests.status, "published"),
          eq(tests.visibility, "public"),
          isNull(tests.deletedAt),
          isNotNull(tests.rightsAttestedAt),
        ),
      )
      .orderBy(desc(tests.updatedAt))
      .limit(5000);

    return [
      ...staticRoutes,
      ...publicTests.map((test) => ({
        url: `${appUrl}/t/${test.slug}`,
        lastModified: test.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
    ];
  } catch (error) {
    console.error("Failed to build sitemap:", error);
    return staticRoutes;
  }
}
