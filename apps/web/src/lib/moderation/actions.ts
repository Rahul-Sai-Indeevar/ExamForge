"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, reports, tests } from "@examforge/db";
import { requireAdmin } from "@/lib/admin";
import { trackEvent } from "@/lib/observability";

const uuidSchema = z.string().uuid();
const reportStatusSchema = z.enum(["open", "reviewing", "resolved", "dismissed"]);

export async function updateReportStatusAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const reportId = uuidSchema.safeParse(formData.get("reportId"));
  const status = reportStatusSchema.safeParse(formData.get("status"));

  if (!reportId.success || !status.success) {
    redirect("/dashboard/admin?error=invalid");
  }

  const db = getDb();
  const [updated] = await db
    .update(reports)
    .set({ status: status.data, updatedAt: new Date() })
    .where(eq(reports.id, reportId.data))
    .returning({ testId: reports.testId });

  if (!updated) {
    redirect("/dashboard/admin?error=not_found");
  }

  await trackEvent("report_status_updated", {
    category: "action",
    userId: admin.id,
    path: "/dashboard/admin",
    payload: { reportId: reportId.data, status: status.data },
  });

  revalidatePath("/dashboard/admin");
  redirect(`/dashboard/admin?updated=${status.data}`);
}

export async function takedownTestAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const reportId = uuidSchema.safeParse(formData.get("reportId"));
  const testId = uuidSchema.safeParse(formData.get("testId"));

  if (!reportId.success || !testId.success) {
    redirect("/dashboard/admin?error=invalid");
  }

  const db = getDb();
  const [test] = await db
    .select({ id: tests.id, slug: tests.slug, title: tests.title, status: tests.status })
    .from(tests)
    .where(eq(tests.id, testId.data))
    .limit(1);

  if (!test) {
    redirect("/dashboard/admin?error=not_found");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(tests)
      .set({ deletedAt: now, status: "archived", updatedAt: now })
      .where(eq(tests.id, test.id));

    await tx
      .update(reports)
      .set({ status: "resolved", updatedAt: now })
      .where(and(eq(reports.testId, test.id), inArray(reports.status, ["open", "reviewing"])));
  });

  await trackEvent("test_takedown", {
    category: "action",
    userId: admin.id,
    path: "/dashboard/admin",
    payload: { testId: test.id, reportId: reportId.data, previousStatus: test.status },
  });

  revalidatePath("/dashboard/admin");
  revalidatePath("/discover");
  revalidatePath("/leaderboard");
  revalidatePath(`/t/${test.slug}`);
  revalidatePath("/dashboard/tests");
  redirect("/dashboard/admin?takedown=1");
}
