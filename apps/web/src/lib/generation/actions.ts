"use server";

import { revalidatePath } from "next/cache";
import type { AiGenerationMetadata } from "@examforge/core";
import { requireUser } from "@/lib/auth";
import { firstIssue } from "@/lib/test-schema";
import { createTestFromGeneratedDocument } from "@/lib/tests/mutations";
import { GenerationError } from "./errors";
import { generateTestWithGemini } from "./gemini";
import { getGenerationQuota, releaseGenerationQuota, reserveGenerationQuota } from "./quota";
import {
  generationInputSchema,
  type GenerationActionResult,
  type GenerationQuotaInfo,
} from "./schema";

function formatResetTime(resetsAt: string): string {
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return "00:00 UTC";
  return `${date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  })} UTC`;
}

function friendlyGenerationError(error: unknown): string {
  if (error instanceof GenerationError) {
    switch (error.code) {
      case "not_configured":
        return error.message;
      case "timeout":
        return "Gemini took too long to generate this test. Try fewer questions or retry. Your daily slot was not used.";
      case "rate_limited":
        return "Gemini's free tier is busy right now. Wait a minute and try again. Your daily slot was not used.";
      case "invalid_response":
        return "Gemini returned an incomplete or invalid test. Your daily slot was not used; please try again.";
      default:
        return "Gemini is temporarily unavailable. Your daily slot was not used; please try again shortly.";
    }
  }
  return "AI generation failed. Your daily slot was not used; please try again.";
}

function refundedQuota(quota: GenerationQuotaInfo): GenerationQuotaInfo {
  const used = Math.max(0, quota.used - 1);
  return { ...quota, used, remaining: Math.max(0, quota.limit - used) };
}

async function safeQuota(
  userId: string,
  fallback: GenerationQuotaInfo,
): Promise<GenerationQuotaInfo> {
  try {
    return await getGenerationQuota(userId);
  } catch (error) {
    console.error("Could not reload generation quota:", error);
    return fallback;
  }
}

export async function generateTestAction(raw: unknown): Promise<GenerationActionResult> {
  const user = await requireUser();
  const parsed = generationInputSchema.safeParse(raw);

  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return {
      ok: false,
      error: "AI generation is not configured on this server. Add GEMINI_API_KEY and try again.",
    };
  }

  const input = parsed.data;
  let reservation;

  try {
    reservation = await reserveGenerationQuota(user.id);
  } catch (error) {
    console.error("Could not reserve generation quota:", error);
    return { ok: false, error: "Could not check your daily generation quota. Please try again." };
  }

  if (!reservation.allowed) {
    return {
      ok: false,
      error: `Daily AI generation limit reached (${reservation.quota.limit} per day). Your allowance resets at ${formatResetTime(reservation.quota.resetsAt)}.`,
      quota: reservation.quota,
    };
  }

  let generated;
  try {
    generated = await generateTestWithGemini(input);
  } catch (error) {
    console.error("AI test generation failed:", error);
    await releaseGenerationQuota(user.id, reservation.reservedAt).catch((releaseError) => {
      console.error("Could not refund generation quota:", releaseError);
    });
    return {
      ok: false,
      error: friendlyGenerationError(error),
      quota: await safeQuota(user.id, refundedQuota(reservation.quota)),
    };
  }

  try {
    const metadata: AiGenerationMetadata = {
      provider: generated.provider,
      model: generated.model,
      topics: input.topics,
      requestedDifficulty: input.difficulty,
      questionStyle: input.style,
      questionCount: generated.document.questions.length,
      durationMinutes: input.durationMinutes,
      generatedAt: new Date().toISOString(),
    };

    const { testId } = await createTestFromGeneratedDocument(user.id, generated.document, {
      subject: input.subject,
      examType: input.examType,
      durationMinutes: input.durationMinutes,
      metadata,
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/tests");
    revalidatePath(`/dashboard/tests/${testId}`);
    revalidatePath(`/dashboard/tests/${testId}/edit`);

    return {
      ok: true,
      testId,
      quota: await safeQuota(user.id, reservation.quota),
    };
  } catch (error) {
    console.error("Could not save the generated test:", error);
    await releaseGenerationQuota(user.id, reservation.reservedAt).catch((releaseError) => {
      console.error("Could not refund generation quota:", releaseError);
    });
    return {
      ok: false,
      error:
        "The test was generated but could not be saved. Your daily slot was not used; please try again.",
      quota: await safeQuota(user.id, refundedQuota(reservation.quota)),
    };
  }
}
