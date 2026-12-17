"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, testRatings } from "@examforge/db";
import { requireUser } from "@/lib/auth";
import { getTestById } from "@/lib/tests/queries";
import type { RatingState } from "./types";

const ratingSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
});

export async function rateTestAction(
  testId: string,
  _previousState: RatingState,
  formData: FormData,
): Promise<RatingState> {
  const user = await requireUser();
  const test = await getTestById(testId);
  if (!test) return { error: "This test is no longer available." };
  if (test.ownerId === user.id) return { error: "You cannot rate your own test." };
  if (test.visibility === "private" || !test.rightsAttestedAt) {
    return { error: "This test is not open for ratings." };
  }

  const parsed = ratingSchema.safeParse({ rating: formData.get("rating") });
  if (!parsed.success) return { error: "Choose a rating from 1 to 5 stars." };

  const db = getDb();
  await db
    .insert(testRatings)
    .values({
      testId: test.id,
      userId: user.id,
      rating: parsed.data.rating,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [testRatings.testId, testRatings.userId],
      set: { rating: parsed.data.rating, updatedAt: new Date() },
    });

  revalidatePath(`/t/${test.slug}`);
  revalidatePath("/discover");
  return { success: "Your rating has been saved." };
}
