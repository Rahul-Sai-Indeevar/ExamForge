import "server-only";

import { createAdminSupabaseClient } from "./supabase/admin";

export const QUESTION_ASSETS_BUCKET = "question-assets";
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 2;

export interface QuestionAssetUpload {
  key: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

/**
 * Upload an extracted diagram to the private question-assets bucket and return
 * its storage path (the value persisted in questions.image_url).
 */
export async function uploadQuestionAsset(
  userId: string,
  fileHash: string,
  asset: QuestionAssetUpload,
  data: Uint8Array,
): Promise<string> {
  const extension =
    asset.mimeType === "image/png" ? "png" : asset.mimeType === "image/jpeg" ? "jpg" : "webp";
  const path = `${userId}/${fileHash}/${asset.key}.${extension}`;
  const admin = createAdminSupabaseClient();
  const { error } = await admin.storage
    .from(QUESTION_ASSETS_BUCKET)
    .upload(path, Buffer.from(data), {
      contentType: asset.mimeType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Could not store question asset: ${error.message}`);
  }

  return path;
}

/**
 * Resolve storage paths to short-lived signed URLs for server-rendered views.
 * Returns a path -> URL map so callers can keep the persisted path in editor
 * state while displaying a signed preview.
 */
export async function signQuestionImagePaths(
  paths: Array<string | null | undefined>,
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(paths.filter((path): path is string => Boolean(path))));
  if (unique.length === 0) return {};

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.storage
    .from(QUESTION_ASSETS_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error || !data) return {};

  const result: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) result[item.path] = item.signedUrl;
  }
  return result;
}

export async function signQuestionImagePath(
  path: string | null | undefined,
): Promise<string | null> {
  if (!path) return null;
  const map = await signQuestionImagePaths([path]);
  return map[path] ?? null;
}
