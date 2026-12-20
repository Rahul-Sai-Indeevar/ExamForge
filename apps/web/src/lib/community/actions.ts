"use server";

import { and, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, reports } from "@examforge/db";
import { requireUser } from "@/lib/auth";
import { trackEvent } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";
import { REPORT_REASON_VALUES } from "./reasons";
import { getTestById } from "@/lib/tests/queries";

const reportSchema = z.object({
  reason: z.enum(REPORT_REASON_VALUES),
  details: z.string().trim().max(1000).optional().default(""),
});

export async function reportTestAction(testId: string, formData: FormData): Promise<void> {
  const user = await requireUser();
  const test = await getTestById(testId);
  if (!test) redirect("/discover");

  if (test.ownerId === user.id) {
    redirect(`/t/${test.slug}?error=report_owner`);
  }

  const limit = await consumeRateLimit("report:create", user.id);
  if (!limit.allowed) {
    await trackEvent("rate_limited", {
      category: "action",
      userId: user.id,
      path: `/t/${test.slug}`,
      payload: { scope: "report:create" },
    });
    redirect(`/t/${test.slug}?error=rate_limit`);
  }

  const parsed = reportSchema.safeParse({
    reason: formData.get("reason"),
    details: formData.get("details") ?? "",
  });

  if (!parsed.success) {
    redirect(`/t/${test.slug}?error=report`);
  }

  const db = getDb();
  const [existing] = await db
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.testId, test.id),
        eq(reports.reporterId, user.id),
        inArray(reports.status, ["open", "reviewing"]),
      ),
    )
    .limit(1);

  if (!existing) {
    await db.insert(reports).values({
      testId: test.id,
      reporterId: user.id,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
    });
    await trackEvent("report_created", {
      category: "action",
      userId: user.id,
      path: `/t/${test.slug}`,
      payload: { testId: test.id, reason: parsed.data.reason },
    });
  }

  redirect(`/t/${test.slug}?reported=1`);
}
