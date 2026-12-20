"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { reviewGateError } from "@examforge/core";
import { requireUser } from "@/lib/auth";
import { captureError, trackEvent } from "@/lib/observability";
import { createDefaultTest } from "@/lib/test-defaults";
import {
  editorTestSchema,
  firstIssue,
  flattenFieldErrors,
  type ActionResult,
} from "@/lib/test-schema";
import {
  cloneVersionToDraft,
  createTestFromEditorInput,
  publishDraftVersion,
  saveDraftContent,
  softDeleteTest,
} from "./mutations";
import { getDraftVersion, getOwnedTest } from "./queries";

function parseInput(raw: unknown) {
  return editorTestSchema.safeParse(raw);
}

function contentRightsError(input: { visibility: string; rightsAttested: boolean }) {
  return input.visibility !== "private" && !input.rightsAttested
    ? "Confirm that you have the right to share this content before making the test public or unlisted."
    : null;
}

export async function createTestAction(): Promise<void> {
  const user = await requireUser();
  const input = createDefaultTest();
  const { testId } = await createTestFromEditorInput(user.id, input);

  revalidatePath("/dashboard/tests");
  redirect(`/dashboard/tests/${testId}/edit`);
}

export async function saveDraftAction(testId: string, raw: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseInput(raw);

  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssue(parsed.error),
      fieldErrors: flattenFieldErrors(parsed.error),
    };
  }

  const rightsError = contentRightsError(parsed.data);
  if (rightsError) return { ok: false, error: rightsError };

  const test = await getOwnedTest(testId, user.id);
  if (!test) return { ok: false, error: "Test not found." };

  const draft = await getDraftVersion(testId);
  if (!draft) {
    return {
      ok: false,
      error: "There is no draft to save. Create a new version first.",
    };
  }

  try {
    const { savedAt } = await saveDraftContent(testId, draft.id, parsed.data);
    revalidatePath("/dashboard/tests");
    revalidatePath(`/dashboard/tests/${testId}`);
    revalidatePath(`/dashboard/tests/${testId}/edit`);
    return { ok: true, savedAt: savedAt.toISOString(), testId };
  } catch (error) {
    await captureError("draft_save_failed", error, {
      userId: user.id,
      path: `/dashboard/tests/${testId}/edit`,
    });
    return { ok: false, error: "Could not save the draft. Please try again." };
  }
}

export async function publishTestAction(testId: string, raw: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseInput(raw);

  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssue(parsed.error),
      fieldErrors: flattenFieldErrors(parsed.error),
    };
  }

  const rightsError = contentRightsError(parsed.data);
  if (rightsError) return { ok: false, error: rightsError };

  const gateError = reviewGateError(parsed.data.questions);
  if (gateError) return { ok: false, error: gateError };

  const test = await getOwnedTest(testId, user.id);
  if (!test) return { ok: false, error: "Test not found." };

  const draft = await getDraftVersion(testId);
  if (!draft) return { ok: false, error: "There is no draft to publish." };

  try {
    await saveDraftContent(testId, draft.id, parsed.data);
    const { publishedAt } = await publishDraftVersion(testId, draft.id);

    revalidatePath("/dashboard/tests");
    revalidatePath(`/dashboard/tests/${testId}`);
    revalidatePath(`/dashboard/tests/${testId}/edit`);
    revalidatePath(`/t/${test.slug}`);

    await trackEvent("test_published", {
      userId: user.id,
      path: `/dashboard/tests/${testId}`,
      payload: {
        testId,
        visibility: parsed.data.visibility,
        aiGenerated: test.aiGenerated,
        questionCount: parsed.data.questions.length,
      },
    });

    return {
      ok: true,
      testId,
      publishedAt: publishedAt.toISOString(),
    };
  } catch (error) {
    await captureError("publish_failed", error, {
      userId: user.id,
      path: `/dashboard/tests/${testId}`,
    });
    return { ok: false, error: "Could not publish the test. Please try again." };
  }
}

export async function cloneDraftAction(testId: string): Promise<void> {
  const user = await requireUser();
  await cloneVersionToDraft(testId, user.id);

  revalidatePath("/dashboard/tests");
  revalidatePath(`/dashboard/tests/${testId}`);
  redirect(`/dashboard/tests/${testId}/edit`);
}

export async function deleteTestAction(testId: string): Promise<void> {
  const user = await requireUser();
  await softDeleteTest(testId, user.id);

  revalidatePath("/dashboard/tests");
  redirect("/dashboard/tests");
}
