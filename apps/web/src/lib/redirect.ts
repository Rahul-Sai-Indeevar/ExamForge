/**
 * Only allow same-origin relative redirect targets. Rejects protocol-relative
 * URLs, backslash tricks and control characters that some browsers normalise.
 */
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}
